import { useQuery } from '@tanstack/react-query';
import { getMySubscription } from '../../service/api/subscription';

/** แพ็กเกจของหอ (แคชไว้ 5 นาที) */
export default function useSubscription(enabled = true) {
    return useQuery({
        queryKey: ['subscription'],
        queryFn: getMySubscription,
        staleTime: 5 * 60 * 1000,
        retry: false,
        enabled,
    });
}
