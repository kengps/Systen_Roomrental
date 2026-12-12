require('dotenv').config();

// DNS สำหรับ mongodb+srv:// — Node 22+ บน Windows บางเครื่อง querySrv ล้ม (ECONNREFUSED)
// ตั้ง DNS_SERVERS=8.8.8.8,1.1.1.1 ใน .env เพื่อใช้ DNS ที่กำหนดแทนของเครื่อง
if (process.env.DNS_SERVERS) {
    const dns = require('dns');
    const servers = process.env.DNS_SERVERS.split(',').map((s) => s.trim()).filter(Boolean);
    if (servers.length) {
        dns.setServers(servers);
        console.log(`🌐 DNS servers: ${servers.join(', ')}`);
    }
}

const express = require('express');
//const cors = require('cors');
const morgan = require('morgan');

const app = express();
const http = require('http')

// Render/Railway ฯลฯ กำหนดพอร์ตผ่าน PORT — ในเครื่องใช้ MY_PORT
const PORT = Number(process.env.PORT) || Number(process.env.MY_PORT) || 6000

if (!process.env.JWT_SECRET || !process.env.JWT_REFRESH_SECRET) {
    console.error('Missing JWT_SECRET or JWT_REFRESH_SECRET in environment');
    process.exit(1);
}

const userRoute = require('./frameworks/webserver/routes/userRoutes');
const adminRoute = require('./frameworks/webserver/routes/adminRoutes');
const loginRoute = require('./frameworks/webserver/routes/login');
const room = require('./frameworks/webserver/routes/room');
const register = require('./frameworks/webserver/routes/registerRoutes');
const apartment = require('./frameworks/webserver/routes/apartmentRoutes');

const {connectDatabases} = require('./frameworks/database/mongoDB/connectMongoose');

// //app.use(cors());
// app.use(morgan("dev"));

// Ensure JSON body parsing
// app.use(express.json());
// app.use(express.urlencoded({ extended: true }));


//Router 
// app.use(`/${process.env.MY_API}`, loginRoute)
// app.use(`/${process.env.MY_API}`, apartment)
// app.use(`/${process.env.MY_API}/user`, userRoute)
// app.use(`/${process.env.MY_API}/admin`, adminRoute)

// app.use(`/${process.env.MY_API}/admin/room`, room)
// app.use(`/${process.env.MY_API}/admin/room`, room)
// app.use(`/${process.env.MY_API}`, register)


// (ลบ route ทดสอบ /asdf, /test ของ Express เดิมออกแล้ว — server ใช้ Hono ด้านล่าง)


// app.use('/img', express.static('Frameworks/uploads'));
//connext server my port
// const server = http.createServer(app);
// server.listen(PORT, async () => {
//     await connectDatabases();
//     console.log(`server is already running on port ${PORT}`)
// })


//hono
// server.js หรือ app.js
const {Hono} = require('hono');
const {logger} = require('hono/logger');
const {etag} = require('hono/etag');
const {cors} = require('hono/cors');
const {serve} = require('@hono/node-server');
const {createNodeWebSocket} = require('@hono/node-ws');
const {serveStatic} = require('@hono/node-server/serve-static');

// Import routes
const appHonoTest = require('./frameworks/webserver/routes/hono/test');
const appLogin = require('./frameworks/webserver/routes/login');
const appApartment = require('./frameworks/webserver/routes/apartmentRoutes');
const appAccount = require('./frameworks/webserver/routes/userRoutes');
const appRooms = require('./frameworks/webserver/routes/room');
const appRegister = require('./frameworks/webserver/routes/registerRoutes');
const appCors = require('./middleware/corsMiddleware');
const appHelmet = require('./middleware/helmetMiddleware');
const appCompression = require('./middleware/compressionMiddleware');
const appMeter = require('./frameworks/webserver/routes/meterRoutes');
const appUploads = require('./frameworks/webserver/routes/uploads');
const {Readable} = require('stream');
const {setupWebSocket} = require('./config/wsConfig');
const appNotifications = require('./frameworks/webserver/routes/notificationRoutes');

// Import WebSocket configuration

const appHono = new Hono();

// WebSocket setup
const {injectWebSocket, upgradeWebSocket} = createNodeWebSocket({app: appHono});

// Health check — ใช้กับ Render health check / ตัวปลุก (cron-job.org, UptimeRobot) ไม่ต้องล็อกอิน
const healthHandler = (c) => {
    const mongoose = require('mongoose');
    const db = ['disconnected', 'connected', 'connecting', 'disconnecting'][mongoose.connection.readyState] || 'unknown';
    c.header('Cache-Control', 'no-store');
    return c.json({ok: true, db, uptime: Math.round(process.uptime()), time: new Date().toISOString()});
};
appHono.get('/health', healthHandler);
appHono.get(`/${process.env.MY_API || 'api'}/health`, healthHandler);

// Apply middleware
appHono.route('*', appCors);
// appHono.use('*', (c, next) => appHelmet.handle(c.req, c.res).then(() => next()));
// appHono.use('*', (c, next) => appCompression.handle(c.req, c.res).then(() => next()));
appHono.use(etag(), logger());

// Static files
appHono.use('/img/*', serveStatic({root: '../server/frameworks/upload'}));

// Apply API routes
appHono.route('/hono', appHonoTest);
appHono.route(`/${process.env.MY_API}`, appLogin);
appHono.route(`/${process.env.MY_API}`, appApartment);
appHono.route(`/${process.env.MY_API}`, appMeter);
appHono.route(`/${process.env.MY_API}`, appAccount);
appHono.route(`/${process.env.MY_API}`, appRooms);
appHono.route(`/${process.env.MY_API}`, appRegister);
appHono.route(`/${process.env.MY_API}`, appUploads);
appHono.route(`/${process.env.MY_API}`, appNotifications);
appHono.route(`/${process.env.MY_API}`, require('./line').routes); // LINE LIFF + Rich Menu (server/line)


// Basic route
appHono.get('/', (c) => c.text('Server is running!'));
appHono.get('/hono', (c) => c.text('Hono!'));


async function start() {
    try {
        await connectDatabases();
        console.log('✅ Database connected!');
        require('./adapters/services/telegramLink').startTelegramPoller();
        require('./adapters/services/rentReminders').startRentReminders();
        // เซ็นบิลเก่าที่ยังไม่มีลายเซ็น (ครั้งแรกที่เปิดใช้ / บิลจากระบบเดิม)
        setTimeout(() => {
            require('./adapters/services/billIntegrity').backfillUnsigned()
                .then((n) => { if (n) console.log(`🔏 signed ${n} existing bills`); })
                .catch((e) => console.error('bill backfill:', e.message));
        }, 10_000);
        console.log(`🚀 Server is starting on port ${PORT}...`);

        const server = http.createServer(async (req, res) => {
            const url = `http://${req.headers.host}${req.url}`;
            const request = new Request(url, {
                method: req.method,
                headers: req.headers,
                body: req.method !== 'GET' && req.method !== 'HEAD' ? req : null,
                duplex: 'half',
            });

            const response = await appHono.fetch(request);
            response.headers.forEach((value, key) => res.setHeader(key, value));
            res.statusCode = response.status;

            if (response.body) {
                Readable.fromWeb(response.body).pipe(res);
            } else {
                res.end();
            }
        });

        setupWebSocket(server)

        server.listen(PORT, () => {
            console.log(`✅ Server running on port ${PORT}`);
            console.log(`🔌 WebSocket server ready at ws://localhost:${PORT}`);
            startKeepAlive();
        });

        return server;
    } catch (error) {
        console.error('❌ Failed to start server:', error);
        process.exit(1);
    }
}

// Handle graceful shutdown
process.on('SIGTERM', () => {
    console.log('🛑 Received SIGTERM, shutting down gracefully...');
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log('🛑 Received SIGINT, shutting down gracefully...');
    process.exit(0);
});

start();
/**
 * กันเซิร์ฟเวอร์หลับ (Render free หลับเมื่อไม่มีคำขอเข้ามา 15 นาที)
 * เซิร์ฟเวอร์จะเรียก /health ของตัวเองทุก KEEPALIVE_MINUTES (ค่าเริ่มต้น 10)
 * URL: ใช้ KEEPALIVE_URL ถ้าตั้งไว้ ไม่งั้นใช้ RENDER_EXTERNAL_URL ที่ Render ใส่ให้อัตโนมัติ + /health
 * ต้องเป็น URL สาธารณะ (ผ่าน proxy ของ Render) ถึงจะนับเป็นคำขอ — localhost ไม่ช่วย
 */
function startKeepAlive() {
    const renderUrl = process.env.RENDER_EXTERNAL_URL;
    const url = process.env.KEEPALIVE_URL || (renderUrl ? `${renderUrl.replace(/\/+$/, '')}/health` : '');
    if (!url) return;
    const minutes = Math.max(1, Number(process.env.KEEPALIVE_MINUTES) || 10);
    setInterval(() => {
        fetch(url, {cache: 'no-store'}).catch((e) => console.warn('keep-alive:', e.message));
    }, minutes * 60 * 1000).unref?.();
    console.log(`💓 Keep-alive: ${url} ทุก ${minutes} นาที`);
}
