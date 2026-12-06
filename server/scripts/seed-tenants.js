/**
 * เพิ่มผู้เช่าตัวอย่างผ่าน API ของเซิร์ฟเวอร์ที่รันอยู่ (ใช้ logic เดียวกับหน้าเว็บ)
 *
 * ใช้:  node scripts/seed-tenants.js [จำนวน] [apartmentId]
 * env:  SEED_API (default http://localhost:7000/api)
 *       SEED_USER / SEED_PASS (default keng@owner / Aa111111)
 *
 * - เลือกห้องที่ยังว่าง ถ้าห้องว่างไม่พอ จะสร้างห้องใหม่ชั้น 9 (901, 902, ...) ให้
 * - username ผู้เช่า: seedXXX (รหัสผ่าน 111111)
 */
const API = process.env.SEED_API || 'http://localhost:7000/api';
const USER = process.env.SEED_USER || 'keng@owner';
const PASS = process.env.SEED_PASS || 'Aa111111';
const COUNT = Number(process.argv[2]) || 10;
const APARTMENT_ID = process.argv[3] || undefined;

const FIRST = ['สมชาย', 'สมหญิง', 'วิชัย', 'มานี', 'ประเสริฐ', 'สุดา', 'อนันต์', 'กมลชนก', 'ธนากร', 'พิมพ์ชนก', 'ชัยวัฒน์', 'นภัสสร'];
const LAST = ['ใจดี', 'รักเรียน', 'มั่นคง', 'ศรีสุข', 'เรืองมณี', 'บุญมา', 'ทองดี', 'แก้วใส', 'สายสุวรรณ', 'พรหมมา', 'วงศ์ไทย', 'อินทร์แก้ว'];
const FEMALE = new Set(['สมหญิง', 'มานี', 'สุดา', 'กมลชนก', 'พิมพ์ชนก', 'นภัสสร']);

async function call(method, path, token, body, query) {
    const url = new URL(API + path);
    if (query) Object.entries(query).forEach(([k, v]) => v != null && url.searchParams.set(k, v));
    const res = await fetch(url, {
        method,
        headers: {'Content-Type': 'application/json', ...(token ? {Authorization: `Bearer ${token}`} : {})},
        body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch { data = text; }
    if (!res.ok || (data && data.status && data.status >= 400)) {
        throw new Error(`${method} ${path} → ${res.status} ${typeof data === 'string' ? data : (data.message || JSON.stringify(data))}`);
    }
    return data;
}

(async () => {
    const login = await call('POST', '/login', null, {username: USER, password: PASS});
    const token = login.token;
    const profileId = login.userPayLoad?.user?.id;
    console.log(`login ${USER} (${login.userPayLoad?.user?.role}) ok`);

    const listRooms = async () => {
        const r = await call('GET', '/listroom', token, null, {profileId, apartmentId: APARTMENT_ID});
        return r.result || r.data || r.listRoom || [];
    };

    let rooms = await listRooms();
    let free = rooms.filter((r) => r.status !== 'unavailable');
    console.log(`ห้องทั้งหมด ${rooms.length} ห้อง, ว่าง ${free.length} ห้อง`);

    if (free.length < COUNT) {
        const used = new Set(rooms.map((r) => `${r.floor}-${r.roomNumber}`));
        const toCreate = [];
        for (let n = 1; toCreate.length < COUNT - free.length && n < 100; n++) {
            const roomNumber = String(900 + n);
            if (!used.has(`9-${roomNumber}`)) toCreate.push({floor: 9, roomNumber});
        }
        await call('POST', '/create-rooms', token, {value: {rooms: toCreate, profileId, apartmentId: APARTMENT_ID}});
        console.log(`สร้างห้องใหม่ ${toCreate.map((r) => r.roomNumber).join(', ')}`);
        rooms = await listRooms();
        free = rooms.filter((r) => r.status !== 'unavailable');
    }

    const stamp = Date.now().toString().slice(-4);
    let ok = 0;
    for (let i = 0; i < COUNT && i < free.length; i++) {
        const room = free[i];
        const first = FIRST[i % FIRST.length];
        const last = LAST[(i * 5) % LAST.length];
        const username = `seed${stamp}${String(i + 1).padStart(2, '0')}`;
        const moveIn = new Date();
        moveIn.setMonth(moveIn.getMonth() - (i % 6));
        try {
            await call('POST', '/add-tenant', token, {
                profileId,
                apartmentId: room.apartmentId || APARTMENT_ID,
                roomId: room._id,
                prefix: FEMALE.has(first) ? 'นางสาว' : 'นาย',
                firstName: first,
                lastName: last,
                phoneNumber: `08${String(10000000 + Math.floor(Math.random() * 89999999))}`,
                deposit: 3000,
                contractDuration: [3, 6, 12][i % 3],
                moveInDate: moveIn.toISOString().slice(0, 10),
                tenancyStatus: 'renting',
                moveOutDate: null,
                username,
                password: '111111',
            });
            ok++;
            console.log(`✓ ห้อง ${room.roomNumber}: ${first} ${last}  (${username} / 111111)`);
        } catch (e) {
            console.log(`✗ ห้อง ${room.roomNumber}: ${e.message}`);
        }
    }
    console.log(`\nเพิ่มผู้เช่าสำเร็จ ${ok}/${COUNT}`);
})().catch((e) => { console.error('ผิดพลาด:', e.message); process.exit(1); });
