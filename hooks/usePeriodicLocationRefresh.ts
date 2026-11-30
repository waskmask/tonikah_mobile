import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAuthStore } from '@/store/authStore';
import { refreshSavedLocation } from '@/lib/locationRefresh';

export function usePeriodicLocationRefresh() {
    const userId = useAuthStore((state) => state.user?._id);
    const completed = useAuthStore((state) => state.user?.profile?.newProfile === false);
    useEffect(() => {
        if (!userId || !completed) return;
        void refreshSavedLocation();
        const subscription = AppState.addEventListener('change', (state) => {
            if (state === 'active') void refreshSavedLocation();
        });
        return () => subscription.remove();
    }, [userId, completed]);
}
