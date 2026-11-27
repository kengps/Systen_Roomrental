import React from 'react'
import { Navigate } from 'react-router-dom';
import persistMiddleware from '../../service/zustand/middleware/persistMiddleware';

// ส่งผู้ใช้ไปหน้าแรกตาม role
// - ยังไม่ล็อกอิน → /auth/login
// - ลูกค้า (User) → /member/homepage
// - Developer / Owner / Admin → /admin/dashboard
const NavigateToDb = () => {
    const { isAuthenticated, user } = persistMiddleware();
    const role = user?.userPayLoad?.user?.role;

    if (!isAuthenticated || !user?.token) {
        return <Navigate to="/auth/login" replace />;
    }

    if (role === 'User') {
        return <Navigate to="/member/homepage" replace />;
    }

    return <Navigate to="/admin/dashboard" replace />;
}

export default NavigateToDb
