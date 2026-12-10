import { useQuery } from '@tanstack/react-query';
import { getMyPermissions } from '../../service/api/permissions';
import persistMiddleware from '../../service/zustand/middleware/persistMiddleware';

/**
 * สิทธิ์รายเมนูของบัญชีที่ล็อกอิน
 * level(key): 'none' | 'view' | 'edit' — เจ้าของหอ/Developer = 'edit' เสมอ, ยังโหลดไม่เสร็จ = 'edit' (ไม่บังหน้า)
 */
export default function usePermissions() {
    const { user } = persistMiddleware();
    const role = String(user?.userPayLoad?.user?.role || '').trim();
    const isStaff = role === 'Admin';
    const q = useQuery({
        queryKey: ['my-permissions', user?.userPayLoad?.user?.id],
        queryFn: getMyPermissions,
        enabled: isStaff,
        staleTime: 60 * 1000,
        retry: false,
    });
    const perms = isStaff ? q.data?.perms : null;
    const level = (key) => (!key || !perms ? 'edit' : perms[key] || 'edit');
    return { role, isStaff, perms, level, loading: isStaff && q.isLoading };
}
