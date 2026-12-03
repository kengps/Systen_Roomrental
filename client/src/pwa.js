/*
 * PWA: ลงทะเบียน service worker + ปุ่มติดตั้งแอป + แจ้งเตือนเมื่อมีเวอร์ชันใหม่
 * - ลงทะเบียนเฉพาะตอน build จริง (import.meta.env.PROD) ไม่ให้ dev server โดนแคช
 * - PWA ต้องเปิดผ่าน HTTPS (ยกเว้น localhost)
 */
import { Button, notification } from 'antd';
import React, { useEffect, useState } from 'react';

/* ---------------- ปุ่มติดตั้งแอป (Android / Chrome / Edge) ---------------- */
let deferredPrompt = null;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn(!!deferredPrompt));

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // เก็บไว้ให้ผู้ใช้กดปุ่ม "ติดตั้งแอป" เอง
    deferredPrompt = e;
    emit();
});
window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    emit();
});

export const isStandalone = () =>
    window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;

/** คืน { canInstall, install } — canInstall เป็น true เมื่อเบราว์เซอร์อนุญาตให้ติดตั้ง */
export const useInstallPrompt = () => {
    const [canInstall, setCanInstall] = useState(!!deferredPrompt);
    useEffect(() => {
        listeners.add(setCanInstall);
        return () => listeners.delete(setCanInstall);
    }, []);
    const install = async () => {
        if (!deferredPrompt) return false;
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        deferredPrompt = null;
        emit();
        return outcome === 'accepted';
    };
    return { canInstall, install };
};

/* ---------------- ลงทะเบียน service worker ---------------- */
const showUpdateNotice = (registration) => {
    const key = 'pwa-update';
    notification.info({
        key,
        message: 'มีเวอร์ชันใหม่',
        description: 'กดอัปเดตเพื่อใช้งานเวอร์ชันล่าสุด',
        duration: 0,
        placement: 'bottomRight',
        btn: React.createElement(
            Button,
            {
                type: 'primary',
                onClick: () => {
                    notification.destroy(key);
                    registration.waiting?.postMessage('SKIP_WAITING');
                },
            },
            'อัปเดต'
        ),
    });
};

export const registerServiceWorker = () => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

    window.addEventListener('load', async () => {
        try {
            const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });

            // ไฟล์ที่โหลดไปก่อน service worker พร้อม (ครั้งแรกที่เปิดแอป) → ส่งให้ SW เก็บลงแคช
            navigator.serviceWorker.ready.then((reg) => {
                const urls = performance.getEntriesByType('resource')
                    .map((e) => e.name)
                    .filter((u) => u.startsWith(window.location.origin + '/assets/'));
                reg.active?.postMessage({ type: 'CACHE_URLS', urls });
            });

            // มี worker ใหม่รออยู่แล้ว (เช่น เปิดแท็บค้างไว้)
            if (registration.waiting && navigator.serviceWorker.controller) showUpdateNotice(registration);

            registration.addEventListener('updatefound', () => {
                const worker = registration.installing;
                worker?.addEventListener('statechange', () => {
                    if (worker.state === 'installed' && navigator.serviceWorker.controller) {
                        showUpdateNotice(registration);
                    }
                });
            });

            // worker ใหม่เริ่มทำงาน → โหลดหน้าใหม่ครั้งเดียว
            let reloaded = false;
            navigator.serviceWorker.addEventListener('controllerchange', () => {
                if (reloaded) return;
                reloaded = true;
                window.location.reload();
            });

            // เช็คอัปเดตทุก 1 ชั่วโมง (แอปที่เปิดค้างไว้บนมือถือ)
            setInterval(() => registration.update().catch(() => {}), 60 * 60 * 1000);
        } catch (err) {
            console.warn('service worker register failed:', err?.message || err);
        }
    });
};

/* ---------------- manifest ตาม role ---------------- */
// แอปเดียวกัน (id "/") แต่ shortcut ต่างกัน: ผู้เช่า = ชำระค่าเช่า/ประวัติ, เจ้าของ = ตรวจการชำระเงิน/ออกบิล
export const setManifestForRole = (role) => {
    const link = document.querySelector('link[rel="manifest"]');
    if (!link) return;
    const r = String(role || '').trim();
    const href = !r ? '/manifest.webmanifest' : r === 'User' ? '/manifest-tenant.webmanifest' : '/manifest-owner.webmanifest';
    if (link.getAttribute('href') !== href) link.setAttribute('href', href);
};
