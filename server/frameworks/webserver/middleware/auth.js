const jwt = require('jsonwebtoken');
const { sendResponseHono } = require('../utils/responseMessage');
const { findeToken } = require('../../../adapters/repositories/login');
const { getCookie } = require('hono/cookie');

exports.auth = async (c, next) => {
    try {
        const bearer = c.req.header('authorization');

        // รองรับ access token จาก Authorization header
        if (bearer && bearer.startsWith('Bearer ')) {
            const accessToken = bearer.split(' ')[1];
            try {
                const decoded = jwt.verify(accessToken, process.env.JWT_SECRET);
                c.set('user', decoded.user);
                return await next();
            } catch (bearerError) {
                // access token หมดอายุ/ไม่ถูกต้อง ให้ลอง cookie refresh token ต่อ
                console.log('auth bearer fallback:', bearerError?.message || bearerError);
            }
        }

        // fallback เป็น refresh token cookie
        const refreshToken = getCookie(c, 'refreshToken');
        const savedToken = await findeToken(refreshToken);

        if (!savedToken) {
            return sendResponseHono(c, 401, 'Token is not recognized or expired');
        }

        const decoded = jwt.verify(savedToken.token, process.env.JWT_REFRESH_SECRET);
        c.set('user', decoded.user);

        return await next();
    } catch (error) {
        console.log('exports.auth error:', error?.message || error);
        return sendResponseHono(c, 401, 'Unauthorized');
    }
};
