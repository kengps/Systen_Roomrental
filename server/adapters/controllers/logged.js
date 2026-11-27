const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const {query, check, matchedData, validationResult} = require('express-validator');
const {sendResponse, sendResponseHono} = require("../../frameworks/webserver/utils/responseMessage");
const Profile = require("../../frameworks/database/mongoDB/models/profile");
const {createTokenLogin, deleteTokenLogin, getExistingToken, findeToken} = require("../repositories/login");
const tokenModel = require("../../frameworks/database/mongoDB/models/tokenModel");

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


//       // เธ•เธฃเธงเธเธชเธญเธเธเธฒเธเธเธฒเธเธเนเธญเธกเธนเธฅ admin เธเนเธญเธ
//       let user = await Profile.findOne({ username: { $regex: new RegExp(`^${username}$`, 'i') } }).populate('role', 'name');


//       if (!user) {
//         // เธ–เนเธฒเนเธกเนเน€เธเธญเนเธเธ—เธฑเนเธเธชเธญเธ เนเธซเนเธชเนเธ response เธเธฅเธฑเธเธงเนเธฒเนเธกเนเธเธ
//         return sendResponse(res, 400, "User not Found!!");
//       }


//       // เธ•เธฃเธงเธเธชเธญเธเธชเธ–เธฒเธเธฐ enabled
//       if (!user.enabled) {
//         return sendResponse(res, 403, "Account is disabled");
//       }

//       // โ… เธ•เธฃเธงเธเธชเธญเธเธงเนเธฒเธกเธต Token เธ—เธตเนเธขเธฑเธเนเธกเนเธซเธกเธ”เธญเธฒเธขเธธเนเธ DB เธซเธฃเธทเธญเนเธกเน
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
//       const expiresIn = 60 * 60 * 6; // เธญเธฒเธขเธธ 3 เธเธฑเนเธงเนเธกเธเธซเธเนเธญเธงเธข ms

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


exports.logged = async (c) => {
    try {
        const {username, password} = await c.req.json()

        const info = getClientIP(c) // info is `ConnInfo`

        if (!username || !password) {
            return sendResponseHono(c, 400, "กรุณาระบุ username หรือ password", null);
        }

        // เธ•เธฃเธงเธเธชเธญเธเธเธฒเธเธเธฒเธเธเนเธญเธกเธนเธฅ admin เธเนเธญเธ
        if (typeof username !== 'string' || typeof password !== 'string') {
            return sendResponseHono(c, 400, "username/password ไม่ถูกต้อง");
        }

        // escape อักขระพิเศษของ regex ไม่งั้นใส่ '.*' แล้วจะไปเจอบัญชีของคนอื่น
        const safeUsername = username.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        let user = await Profile.findOne({username: {$regex: new RegExp(`^${safeUsername}$`, 'i')}}).populate('role', 'name');


        if (!user) {
            // เธ–เนเธฒเนเธกเนเน€เธเธญเนเธเธ—เธฑเนเธเธชเธญเธ เนเธซเนเธชเนเธ response เธเธฅเธฑเธเธงเนเธฒเนเธกเนเธเธ
            return sendResponseHono(c, 400, "User not Found!!");
        }


        // เธ•เธฃเธงเธเธชเธญเธเธชเธ–เธฒเธเธฐ enabled
        if (!user.enabled) {
            return sendResponseHono(c, 403, "Account is disabled");
        }

        const passIsMatch = await bcrypt.compare(password, user.password || '');
        if (!passIsMatch) {
            return sendResponseHono(c, 401, "Password Invalid")
        }

        // ลบ refresh token เดิม *หลัง* ตรวจรหัสผ่านผ่านแล้วเท่านั้น
        // (เดิมลบก่อน ทำให้ใครพิมพ์รหัสผิดด้วย username ของคนอื่นก็เตะเขาออกได้)
        let existingToken = await getExistingToken(
            user._id.toString(),
        );

        if (existingToken) {
            await deleteTokenLogin(existingToken._id);
        }
        const roleName = user.role?.name?.trim();

        const userPayLoad = {
            user: {
                username: user.username,
                role: roleName,
                id: user._id,
            },
        };
        const expiresIn = 60 * 60 * 6; // เธญเธฒเธขเธธ 3 เธเธฑเนเธงเนเธกเธเธซเธเนเธญเธงเธข ms
        const refreshTokenExpireInSeconds = 60 * 60 * 24 * 7; // ให้ตรงกับอายุ JWT และ cookie (7 วัน)
        //const token = jwt.sign(userPayLoad, "jwtSecret", { expiresIn: expiresIn });


        // เธชเธฃเนเธฒเธ Token
        const token = jwt.sign(userPayLoad, process.env.JWT_SECRET, {expiresIn: "6h"});
        const refreshToken = jwt.sign(userPayLoad, process.env.JWT_REFRESH_SECRET, {expiresIn: "7d"});


        const fff = await createTokenLogin(user._id.toString(), refreshToken, new Date(Date.now() + refreshTokenExpireInSeconds * 1000))

        setCookie(c, 'refreshToken', refreshToken, {
            httpOnly: true,
            // secure: process.env.NODE_ENV === 'production',
            // sameSite: process.env.NODE_ENV === 'production' ? 'Strict' : 'Lax',
            secure: String(process.env.MY_URL_FRONT || '').startsWith('https://'),
            sameSite: String(process.env.MY_URL_FRONT || '').startsWith('https://') ? 'None' : 'Lax',
            maxAge: 7 * 24 * 60 * 60, // 7 เธงเธฑเธ
            path: '/',
        })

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
    const currentRefresh = getCookie(c, 'refreshToken');
    let id = null;
    if (currentRefresh) {
        const saved = await tokenModel.findOneAndDelete({token: currentRefresh}).exec();
        id = saved?.userId || null;
    }

    setCookie(c, 'refreshToken', '', {
        httpOnly: true,
        secure: String(process.env.MY_URL_FRONT || '').startsWith('https://'),
        sameSite: String(process.env.MY_URL_FRONT || '').startsWith('https://') ? 'None' : 'Lax',
        maxAge: 0,
        path: '/'
    })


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

    const refreshToken = getCookie(c, 'refreshToken'); // โ… เนเธเน getCookie

    if (!refreshToken) {
        return c.json({error: "No refresh token"}, 401); // โ… เนเธเน c.json
    }

    try {
        const payload = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);

        // เธ•เธฃเธงเธเธชเธญเธเธงเนเธฒ Refresh Token เธขเธฑเธเธญเธขเธนเนเนเธ DB
        const savedToken = await findeToken(refreshToken);
        if (!savedToken) {

            return c.json({error: "Invalid refresh token"}, 403);
        }

        // เธชเธฃเนเธฒเธ Access Token เนเธซเธกเน
        const newAccessToken = jwt.sign(
            {
                user: { // โ… เนเธซเนเธ•เธฃเธเธเธฑเธ structure เน€เธ”เธดเธก
                    id: payload.user.id,
                    role: payload.user.role,
                    username: payload.user.username
                }
            },
            process.env.JWT_SECRET, // โ… เนเธเน string เน€เธ”เธตเธขเธงเธเธฑเธเธ—เธตเน login
            {expiresIn: "15m"}
        );


        return c.json({accessToken: newAccessToken});

    } catch (err) {
        console.log('JWT Error:', err);
        return c.json({error: "Invalid or expired refresh token"}, 403);
    }


}
