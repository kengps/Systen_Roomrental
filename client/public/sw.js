/*
 * Service worker ของระบบห้องเช่า (เขียนเอง ไม่ใช้ plugin)
 *
 * แคชเฉพาะ "เปลือกแอป" (HTML / JS / CSS / ฟอนต์ / ไอคอน) เพื่อให้เปิดแอปได้เร็วและเปิดได้แม้เน็ตหลุด
 * ไม่แคช API เด็ดขาด (บิล การชำระเงิน ข้อมูลผู้เช่า ต้องสดจาก server เสมอ)
 *
 * เมื่อแก้ไฟล์นี้ ให้เปลี่ยน VERSION เพื่อให้เครื่องผู้ใช้ล้างแคชเก่า
 */
const VERSION = 'v5';
const SHELL_CACHE = `shell-${VERSION}`;
const ASSET_CACHE = `assets-${VERSION}`;
const FONT_CACHE = `fonts-${VERSION}`;

// ไฟล์ที่แคชจากคำขอธรรมดา vs คำขอแบบ module (มี Origin) ต้องถือเป็นไฟล์เดียวกัน
const MATCH = { ignoreVary: true };

const SHELL_URLS = ['/', '/manifest.webmanifest', '/manifest-tenant.webmanifest', '/manifest-owner.webmanifest', '/favicon.svg', '/pwa/icon-192.png', '/pwa/icon-512.png'];

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const shell = await caches.open(SHELL_CACHE);
        await shell.addAll(SHELL_URLS);
        // ไฟล์หลักที่ index.html อ้างถึง (JS/CSS ตัวแรก) → เปิดแอปตอนออฟไลน์ได้ตั้งแต่ครั้งแรก
        try {
            const html = await (await fetch('/', { cache: 'no-store' })).text();
            const urls = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
            if (urls.length) await (await caches.open(ASSET_CACHE)).addAll(urls);
        } catch (e) { /* ออนไลน์ครั้งหน้าจะแคชเอง */ }
    })());
});

self.addEventListener('activate', (event) => {
    const keep = [SHELL_CACHE, ASSET_CACHE, FONT_CACHE];
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => !keep.includes(k)).map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('message', (event) => {
    // หน้าเว็บสั่งให้ใช้เวอร์ชันใหม่ทันที (กดปุ่ม "อัปเดต")
    if (event.data === 'SKIP_WAITING') self.skipWaiting();
    // หน้าเว็บส่งรายการไฟล์ที่โหลดไปแล้วก่อน service worker เริ่มทำงาน → เก็บลงแคช
    if (event.data?.type === 'CACHE_URLS' && Array.isArray(event.data.urls)) {
        const urls = event.data.urls.filter((u) => {
            try { const x = new URL(u, self.location.origin); return x.origin === self.location.origin && x.pathname.startsWith('/assets/'); } catch { return false; }
        });
        event.waitUntil(caches.open(ASSET_CACHE).then((c) => Promise.all(urls.map((u) => c.match(u, MATCH).then((hit) => hit || c.add(u).catch(() => {}))))));
    }
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);

    // ฟอนต์ Google: cache-first (ไฟล์ไม่เปลี่ยน)
    if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
        event.respondWith(cacheFirst(req, FONT_CACHE));
        return;
    }

    // อย่างอื่นที่ไม่ใช่โดเมนเดียวกัน (API server, S3, ฯลฯ) → ไม่ยุ่ง
    if (url.origin !== self.location.origin) return;
    // เผื่อกรณี deploy API ไว้โดเมนเดียวกันใต้ /api หรือ socket
    if (url.pathname.startsWith('/api') || url.pathname.startsWith('/socket.io') || url.pathname.startsWith('/img/')) return;

    // เปิดหน้า (navigation): network-first → ถ้าออฟไลน์ใช้ index.html ที่แคชไว้ (SPA)
    if (req.mode === 'navigate') {
        event.respondWith(
            fetch(req)
                .then((res) => {
                    const copy = res.clone();
                    caches.open(SHELL_CACHE).then((c) => c.put('/', copy));
                    return res;
                })
                .catch(() => caches.match('/', MATCH))
        );
        return;
    }

    // ไฟล์ build ของ Vite (/assets/*-[hash].js|css) ชื่อไม่ซ้ำ → cache-first
    if (url.pathname.startsWith('/assets/')) {
        event.respondWith(cacheFirst(req, ASSET_CACHE));
        return;
    }

    // ไฟล์ static อื่นๆ (ไอคอน รูป เสียง): stale-while-revalidate
    event.respondWith(
        caches.open(ASSET_CACHE).then(async (cache) => {
            const cached = await cache.match(req, MATCH);
            const network = fetch(req)
                .then((res) => {
                    if (res.ok) cache.put(req, res.clone());
                    return res;
                })
                .catch(() => cached);
            return cached || network;
        })
    );
});

async function cacheFirst(req, cacheName) {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(req, MATCH);
    if (cached) return cached;
    const res = await fetch(req);
    // ไฟล์ที่ไม่มีแล้ว server จะส่ง index.html กลับมาแทน → อย่าเก็บลงแคชเป็นไฟล์ JS/CSS
    const isHtml = (res.headers.get('content-type') || '').includes('text/html');
    if ((res.ok && !isHtml) || res.type === 'opaque') cache.put(req, res.clone());
    return res;
}
