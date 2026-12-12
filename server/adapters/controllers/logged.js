const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const {query, check, matchedData, validationResult} = require('express-validator');
const {sendResponse, sendResponseHono} = require("../../frameworks/webserver/utils/responseMessage");
const Profile = require("../../frameworks/database/mongoDB/models/profile");
const tokenModel = require("../../frameworks/database/mongoDB/models/tokenModel");
const session = require("../services/session");

// ตั้งค่า cookie ของ refresh token (ใช้ร่วมกันทุกจุด)
// หน้าเว็บเปิดผ่าน https (เช่น Firebase) และอยู่คนละโดเมนกับ API → cookie ต้องเป็น SameSite=None; Secure
const refreshCookieOptions = (maxAge, c) => {
    const origin = c?.req?.header?.('origin') || '';
    const https = origin ? origin.startsWith('https://') : require('../../utils/frontOrigins').primaryFront().startsWith('https://');
    return {httpOnly: true, secure: https, sameSite: https ? 'None' : 'Lax', maxAge, path: '/'};
};

const {setCookie, getCookie} = require('hono/cookie');
const {SubmitLogs} = require("../repositories/logactions/logactionsRepository");
const {GetIpAddress, getClientIP} = require("../../frameworks/services/getIpAddress");
const {getConnInfo} = require("@hono/node-server/conninfo");

// exports.logged = [
//   check('username').trim().escape(),
//   check('password').trim().escape(),
//   check('role').trim().escape(),
//   async (req, res) => {
//     try {
//       const errors = validationResult(req);
//       if (!errors.isEmpty()) {
//         // return res.status(400).json({ errors: errors.array() });
//         return sendResponse(res, 400, errors.array());
//       }
//       const { username, password, role } = req.body;


//       // ตรวจสอบจากฐานข้อมูล admin ก่อน
//       let user = await Profile.findOne({ username: { $regex: new RegExp(`^${username}$`, 'i') } }).populate('role', 'name');


//       if (!user) {
//         // ถ้าไม่เจอในทั้งสอง ให้ส่ง response กลับว่าไม่พบ
//         return sendResponse(res, 400, "User not Found!!");
//       }


//       // ตรวจสอบสถานะ enabled
//       if (!user.enabled) {
//         return sendResponse(res, 403, "Account is disabled");
//       }

//       // ✅ ตรวจสอบว่ามี Token ที่ยังไม่หมดอายุใน DB หรือไม่
//       let existingToken = await getExistingToken(
//         user._id.toString(),
//       );

//       if (existingToken) {
//         await deleteTokenLogin(existingToken._id);
//       }


//       const passIsMatch = await bcrypt.compare(password, user.password);
//       if (!passIsMatch) {

//         return sendResponse(res, 401, "Password Invalid")
//       }
//       const roleName = user.role?.name;

//       const userPayLoad = {
//         user: {
//           username: user.username,
//           role: roleName,
//           id: user._id,
//         },
//       };
//       const expiresIn = 60 * 60 * 6; // อายุ 3 ชั่วโมงหน่อวย ms

//       const token = jwt.sign(userPayLoad, "jwtSecret", { expiresIn: expiresIn });


//       const fff = await createTokenLogin(user._id.toString(), token, new Date(Date.now() + expiresIn * 1000))


//       return res.json({
//         messages: "Login successfully!",
//         token: decodeURIComponent(token),
//         userPayLoad: {
//           user: {
//             username: decodeURIComponent(user.username),
//             role: decodeURIComponent(roleName),
//             id: decodeURIComponent(user._id),
//           }

//         },
//       });


//     } catch (error) {

//       return sendResponse(res, 400, "Server is Error");

//     }

//   }
// ]


/**
 * ออก session ให้บัญชีที่ยืนยันตัวตนแล้ว (ใช้ร่วมกับการเข้าระบบผ่าน LINE — server/line)
 * คืนค่ารูปแบบเดียวกับ POST /login
 */
exports.issueLoginSession = async (c, user, action = 'login') => {
    const roleName = user.role?.name?.trim();
    await session.revokeUser(user._id);
    const sessionUser = {id: user._id, role: roleName, username: user.username};
    const token = session.signAccess(sessionUser);
    const refresh = await session.issueRefresh(sessionUser);
    setCookie(c, 'refreshToken', refresh.token, refreshCookieOptions(refresh.maxAgeSec, c));
    await SubmitLogs({ipAddress: getClientIP(c) || '', action, actor: user._id, details: {user: sessionUser}}).catch(() => {});
    return {
        messages: 'Login successfully!',
        token,
        userPayLoad: {user: {username: user.username, role: roleName, id: String(user._id)}},
    };
};

exports.logged = async (c) => {
    try {
        const {username, password} = await c.req.json()

        const info = getClientIP(c) // info is `ConnInfo`
        const limiter = require('../../utils/loginLimiter')
        const ipKey = String(info || 'unknown')

        if (!username || !password) {
            return sendResponseHono(c, 400, "กรุณาระบุ username หรือ password", null);
        }

        // ตรวจสอบจากฐานข้อมูล admin ก่อน
        if (typeof username !== 'string' || typeof password !== 'string') {
            return sendResponseHono(c, 400, "username/password ไม่ถูกต้อง");
        }

        // BUG-007: ลองรหัสผิดหลายครั้ง → ล็อกชั่วคราว
        const wait = limiter.retryAfter(ipKey, username)
        if (wait > 0) {
            c.header('Retry-After', String(wait))
            return sendResponseHono(c, 429, `ลองเข้าสู่ระบบผิดหลายครั้ง กรุณารอ ${Math.ceil(wait / 60)} นาที แล้วลองใหม่`)
        }

        // escape อักขระพิเศษของ regex ไม่งั้นใส่ '.*' แล้วจะไปเจอบัญชีของคนอื่น
        const safeUsername = username.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        let user = await Profile.findOne({username: {$regex: new RegExp(`^${safeUsername}$`, 'i')}}).populate('role', 'name');


        if (!user) {
            // ถ้าไม่เจอในทั้งสอง ให้ส่ง response กลับว่าไม่พบ
            limiter.fail(ipKey, username)
            return sendResponseHono(c, 400, "User not Found!!");
        }


        // ตรวจสอบสถานะ enabled
        if (!user.enabled) {
            return sendResponseHono(c, 403, "Account is disabled");
        }

        const passIsMatch = await bcrypt.compare(password, user.password || '');
        if (!passIsMatch) {
            limiter.fail(ipKey, username)
            return sendResponseHono(c, 401, "Password Invalid")
        }
        limiter.success(ipKey, username)

        const roleName = user.role?.name?.trim();

        const userPayLoad = {
            user: {
                username: user.username,
                role: roleName,
                id: user._id,
            },
        };

        // ล็อกอินได้ทีละเครื่อง: ยกเลิก session เดิมทั้งหมดของบัญชีนี้ (หลังตรวจรหัสผ่านผ่านแล้วเท่านั้น)
        await session.revokeUser(user._id);

        // access token อายุสั้น (15 นาที) + refresh token ตาม role (ผู้เช่า 30 วัน / เจ้าของ-แอดมิน 7 วัน, sliding)
        const sessionUser = {id: user._id, role: roleName, username: user.username};
        const token = session.signAccess(sessionUser);
        const refresh = await session.issueRefresh(sessionUser);
        setCookie(c, 'refreshToken', refresh.token, refreshCookieOptions(refresh.maxAgeSec, c));

        await SubmitLogs(
            {
                ipAddress: info || '',
                action: "login",
                actor: user._id,
                details: userPayLoad
            }
        )


        return c.json({
            messages: "Login successfully!",
            token: decodeURIComponent(token),
            userPayLoad: {
                user: {
                    username: decodeURIComponent(user.username),
                    role: decodeURIComponent(roleName),
                    id: decodeURIComponent(user._id),
                }

            },
        });


        //return c.json({ message: "keng" })
    } catch (error) {
        console.error('login error:', error?.message || error);
        return sendResponseHono(c, 500, "Server is Error");
    }
}

exports.logouted = async (c) => {
    // ไม่เชื่อ id จาก body (เดิมใครก็ส่ง id ของคนอื่นมาเตะออกได้)
    // ลบเฉพาะ refresh token ใน cookie ของคนที่กด logout เอง
    // ยกเลิกทั้ง session (family) ของ token ใน cookie นี้
    const currentRefresh = getCookie(c, 'refreshToken');
    let id = null;
    if (currentRefresh) {
        const saved = await session.findRecord(currentRefresh);
        id = saved?.userId || null;
        if (saved?.family) await session.revokeFamily(saved.family);
        else if (saved) await tokenModel.deleteOne({_id: saved._id});
    }

    setCookie(c, 'refreshToken', '', refreshCookieOptions(0, c))


    await SubmitLogs(
        {
            ipAddress: 0 || '',
            action: "logout",
            actor: id || undefined,
            details: ''
        }
    )

    return c.json({message: 'logout successfully'})

}

exports.refreshToken = async (c) => {
    // หมุน refresh token ทุกครั้ง (rotation) + ต่ออายุ session (sliding)
    // ถ้าเจอ token เก่าที่ถูกแทนไปแล้ว = หลุด → ระบบยกเลิกทั้ง session ให้
    try {
        const result = await session.rotate(getCookie(c, 'refreshToken'));
        if (!result.ok) {
            const message = {
                missing: 'No refresh token',
                invalid: 'Invalid refresh token',
                expired: 'Session expired',
                idle: 'Session expired (inactive)',
                reused: 'Session revoked',
            }[result.reason] || 'Invalid refresh token';
            if (result.reason !== 'missing') setCookie(c, 'refreshToken', '', refreshCookieOptions(0, c));
            return c.json({error: message, reason: result.reason}, result.status || 401);
        }
        if (result.refresh) {
            setCookie(c, 'refreshToken', result.refresh.token, refreshCookieOptions(result.refresh.maxAgeSec, c));
        }
        return c.json({accessToken: result.accessToken});
    } catch (err) {
        console.error('refresh error:', err?.message || err);
        return c.json({error: 'Invalid or expired refresh token'}, 401);
    }
};
