/** เรียก LINE API (Messaging API / LINE Login) */
const { API, API_DATA } = require('../config');

async function call(base, token, method, path, body, headers = {}) {
    try {
        const isRaw = Buffer.isBuffer(body);
        const res = await fetch(`${base}${path}`, {
            method,
            headers: {
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                ...(body && !isRaw ? { 'Content-Type': 'application/json' } : {}),
                ...headers,
            },
            body: body ? (isRaw ? body : JSON.stringify(body)) : undefined,
        });
        const text = await res.text();
        let data = null;
        try { data = text ? JSON.parse(text) : null; } catch { data = { message: text }; }
        return { ok: res.ok, status: res.status, data };
    } catch (e) {
        return { ok: false, status: 0, data: { message: e.message } };
    }
}

const errText = (r) => {
    if (r.status === 401) return 'Channel access token ไม่ถูกต้องหรือหมดอายุ';
    const details = (r.data?.details || []).map((d) => `${d.property || ''} ${d.message || ''}`.trim()).filter(Boolean).join(', ');
    return [r.data?.message || `LINE ตอบกลับ ${r.status}`, details].filter(Boolean).join(' — ');
};

/** ตรวจ ID token จาก LIFF กับ LINE Login → { ok, sub, name, picture } */
async function verifyIdToken(idToken, channelId) {
    try {
        const res = await fetch(`${API}/oauth2/v2.1/verify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ id_token: String(idToken || ''), client_id: String(channelId || '') }).toString(),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.sub) return { ok: false, error: data?.error_description || 'ยืนยันตัวตนกับ LINE ไม่สำเร็จ' };
        return { ok: true, sub: data.sub, name: data.name || '', picture: data.picture || '' };
    } catch (e) {
        return { ok: false, error: e.message };
    }
}

/** token ของ LINE Login channel (แบบ stateless อายุ 15 นาที) — ใช้กับ LIFF Server API */
async function loginChannelToken(channelId, channelSecret) {
    try {
        const res = await fetch(`${API}/oauth2/v3/token`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ grant_type: 'client_credentials', client_id: String(channelId), client_secret: String(channelSecret) }).toString(),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.access_token) return { ok: false, error: data.error_description || data.message || 'Channel ID หรือ Channel secret ไม่ถูกต้อง' };
        return { ok: true, token: data.access_token };
    } catch (e) {
        return { ok: false, error: e.message };
    }
}

// LIFF Server API (ใช้ token ของ LINE Login channel)
const liffApps = {
    list: (token) => call(API, token, 'GET', '/liff/v1/apps'),
    add: (token, body) => call(API, token, 'POST', '/liff/v1/apps', body),
    update: (token, liffId, body) => call(API, token, 'PUT', `/liff/v1/apps/${encodeURIComponent(liffId)}`, body),
};

const richMenu = {
    validate: (token, obj) => call(API, token, 'POST', '/v2/bot/richmenu/validate', obj),
    create: (token, obj) => call(API, token, 'POST', '/v2/bot/richmenu', obj),
    uploadImage: (token, id, buf, type) => call(API_DATA, token, 'POST', `/v2/bot/richmenu/${encodeURIComponent(id)}/content`, buf, { 'Content-Type': type }),
    setDefault: (token, id) => call(API, token, 'POST', `/v2/bot/user/all/richmenu/${encodeURIComponent(id)}`),
    linkUser: (token, userId, id) => call(API, token, 'POST', `/v2/bot/user/${encodeURIComponent(userId)}/richmenu/${encodeURIComponent(id)}`),
    unlinkUser: (token, userId) => call(API, token, 'DELETE', `/v2/bot/user/${encodeURIComponent(userId)}/richmenu`),
    // ทีละไม่เกิน 500 คน
    bulkLink: (token, id, userIds) => call(API, token, 'POST', '/v2/bot/richmenu/bulk/link', { richMenuId: id, userIds }),
    bulkUnlink: (token, userIds) => call(API, token, 'POST', '/v2/bot/richmenu/bulk/unlink', { userIds }),
    clearDefault: (token) => call(API, token, 'DELETE', '/v2/bot/user/all/richmenu'),
    remove: (token, id) => call(API, token, 'DELETE', `/v2/bot/richmenu/${encodeURIComponent(id)}`),
};

module.exports = { verifyIdToken, richMenu, errText, loginChannelToken, liffApps };
