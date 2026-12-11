import * as React from "react";

/**
 * หน้าจอโหลดเต็มจอ — โทนเดียวกับแอป (พื้นสว่าง การ์ดขาว สีหลักของธีม)
 * props เดิมยังรับได้ (variant / theme ไม่มีผลแล้ว)
 */
const css = `
.rr-load { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center;
  background: radial-gradient(1200px 600px at 50% -10%, #EEF0FF 0%, rgba(238,240,255,0) 60%), #F4F5F9;
  font-family: 'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif; animation: rr-fade .25s ease both; }
.rr-load-card { display: flex; flex-direction: column; align-items: center; gap: 18px; padding: 32px 40px;
  background: #FFFFFF; border: 1px solid #E6E8F0; border-radius: 24px; box-shadow: 0 20px 50px -20px rgba(15,23,42,.18); }
.rr-load-mark { position: relative; display: flex; align-items: center; justify-content: center; }
.rr-load-ring { position: absolute; inset: 0; border-radius: 50%; border: 3px solid #EEF0FF; border-top-color: #4F46E5; border-right-color: #4F46E5;
  animation: rr-spin .9s linear infinite; }
.rr-load-logo { border-radius: 30%; background: #4F46E5; color: #fff; display: flex; align-items: center; justify-content: center;
  box-shadow: 0 8px 20px rgba(79,70,229,.35); animation: rr-pulse 1.6s ease-in-out infinite; }
.rr-load-text { font-size: 15px; font-weight: 600; color: #0F172A; display: flex; align-items: baseline; gap: 2px; }
.rr-load-dots span { display: inline-block; width: 4px; height: 4px; margin-left: 3px; border-radius: 50%; background: #4F46E5;
  animation: rr-dot 1.2s ease-in-out infinite; }
.rr-load-dots span:nth-child(2) { animation-delay: .15s; }
.rr-load-dots span:nth-child(3) { animation-delay: .3s; }
.rr-load-sub { margin-top: -10px; font-size: 12.5px; color: #94A3B8; }
@keyframes rr-spin { to { transform: rotate(360deg); } }
@keyframes rr-pulse { 0%,100% { transform: scale(1); } 50% { transform: scale(.92); } }
@keyframes rr-dot { 0%,80%,100% { opacity: .25; transform: translateY(0); } 40% { opacity: 1; transform: translateY(-3px); } }
@keyframes rr-fade { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .rr-load-ring, .rr-load-logo, .rr-load-dots span { animation-duration: 3s; } }
`;

const SIZES = { sm: 56, md: 72, lg: 92 };

const LoadingComponent = ({ text = "กำลังโหลด", className = "", size = "md", sub = "ระบบจัดการหอพัก" }) => {
    const s = SIZES[size] || SIZES.md;
    const logo = Math.round(s * 0.56);
    return (
        <div className={`rr-load ${className}`} role="status" aria-live="polite">
            <style>{css}</style>
            <div className="rr-load-card">
                <div className="rr-load-mark" style={{ width: s, height: s }}>
                    <div className="rr-load-ring" />
                    <div className="rr-load-logo" style={{ width: logo, height: logo }}>
                        <svg viewBox="0 0 24 24" width={logo * 0.55} height={logo * 0.55} fill="none" stroke="currentColor"
                             strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V20h14V9.5" /><path d="M10 20v-5h4v5" />
                        </svg>
                    </div>
                </div>
                <div className="rr-load-text">
                    {String(text).replace(/[.\s]+$/, "")}
                    <span className="rr-load-dots" aria-hidden="true"><span /><span /><span /></span>
                </div>
                {sub && <div className="rr-load-sub">{sub}</div>}
            </div>
        </div>
    );
};

export default LoadingComponent;
