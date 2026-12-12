/**
 * ให้การแจ้งเตือนทั้งแอปเป็นแบบเดียวกัน (การ์ด react-toastify ตามธีม — ดู GlobalStyles)
 * - antd message.success/error/info/warning/loading/open/destroy → toast
 * - SweetAlert2 ที่ใช้แจ้งผล (icon success/error/info/warning ไม่มีปุ่มยกเลิก/ช่องกรอก) → toast
 *   (กล่องยืนยันที่มีปุ่มยกเลิก เช่น "ออกจากระบบ?" ยังเป็นกล่องเหมือนเดิม)
 * import ครั้งเดียวใน main.jsx
 */
import { message } from 'antd';
import Swal from 'sweetalert2';
import { toast } from 'react-toastify';

const TYPES = ['success', 'error', 'info', 'warning', 'loading'];
const keyed = new Map(); // antd key → toast id

const toText = (v) => (v === undefined || v === null ? '' : v);

function show(type, content, duration, key) {
    const autoClose = type === 'loading' ? false : (typeof duration === 'number' ? (duration <= 0 ? false : duration * 1000) : undefined);
    const opts = autoClose === undefined ? {} : { autoClose };
    const existing = key !== undefined ? keyed.get(key) : undefined;
    let id;
    if (existing !== undefined && toast.isActive(existing)) {
        toast.update(existing, {
            render: toText(content),
            type: type === 'loading' ? 'default' : type,
            isLoading: type === 'loading',
            autoClose: type === 'loading' ? false : (opts.autoClose ?? 3500),
            closeOnClick: type !== 'loading',
        });
        id = existing;
    } else {
        id = type === 'loading' ? toast.loading(toText(content), opts) : toast[type === 'warning' ? 'warning' : type](toText(content), opts);
    }
    if (key !== undefined) keyed.set(key, id);
    const close = () => toast.dismiss(id);
    // antd คืนค่าที่ทั้งเรียกปิดได้ และ await ได้
    close.then = (resolve) => Promise.resolve(true).then(resolve);
    return close;
}

// antd: message.x(content, duration?, onClose?) หรือ message.x({ content, duration, key })
for (const t of TYPES) {
    message[t] = (arg, duration) => {
        if (arg && typeof arg === 'object' && !Array.isArray(arg) && ('content' in arg || 'key' in arg)) {
            return show(t, arg.content, arg.duration, arg.key);
        }
        return show(t, arg, duration);
    };
}
message.open = (cfg = {}) => show(TYPES.includes(cfg.type) ? cfg.type : 'info', cfg.content, cfg.duration, cfg.key);
message.destroy = (key) => {
    if (key === undefined) { toast.dismiss(); keyed.clear(); return; }
    const id = keyed.get(key);
    if (id !== undefined) toast.dismiss(id);
    keyed.delete(key);
};

// SweetAlert2: กล่องแจ้งผลลัพธ์ → toast
const origFire = Swal.fire.bind(Swal);
Swal.fire = (...args) => {
    const o = args[0];
    const isNotice = o && typeof o === 'object'
        && ['success', 'error', 'info', 'warning'].includes(o.icon)
        && !o.showCancelButton && !o.showDenyButton && !o.input && !o.html && !o.preConfirm;
    if (!isNotice) return origFire(...args);
    const text = [o.title, o.text].filter(Boolean).join(' — ');
    const fn = o.icon === 'warning' ? toast.warning : toast[o.icon];
    fn(text, o.timer ? { autoClose: Math.max(2000, o.timer) } : {});
    return Promise.resolve({ isConfirmed: true, isDenied: false, isDismissed: false, value: true });
};
