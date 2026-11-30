import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import * as Location from 'expo-location';
import { useAuthStore } from '@/store/authStore';
import { hasSavedLocation, refreshSavedLocation, type LocationRefreshState } from '@/lib/locationRefresh';

export type ExploreLocationState = 'checking' | LocationRefreshState;

export function useExploreLocationGate() {
    const userId = useAuthStore((state) => state.user?._id);
    const saved = useAuthStore((state) => hasSavedLocation(state.user?.profile));
    const [state, setState] = useState<ExploreLocationState>('checking');
    const [retrying, setRetrying] = useState(false);
    const mounted = useRef(false);
    const inFlight = useRef<string | null>(null);
    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);
    const check = useCallback(async () => {
        if (!userId || useAuthStore.getState().user?._id !== userId || inFlight.current === userId) return;
        inFlight.current = userId;
        setRetrying(true);
        try {
            const result = await refreshSavedLocation();
            if (mounted.current && useAuthStore.getState().user?._id === userId) {
                // Failed maintenance never discards the saved location.
                setState(hasSavedLocation(useAuthStore.getState().user?.profile) ? 'ready' : result);
            }
        } finally {
            if (inFlight.current === userId) {
                inFlight.current = null;
                if (mounted.current) setRetrying(false);
            }
        }
    }, [userId]);
    useFocusEffect(useCallback(() => {
        void check();
        const subscription = AppState.addEventListener('change', (next) => {
            if (next === 'active') void check();
        });
        return () => subscription.remove();
    }, [check, saved]));
    const retry = useCallback(async () => {
        try {
            const permission = await Location.getForegroundPermissionsAsync();
            if (permission.status !== Location.PermissionStatus.GRANTED && permission.canAskAgain) {
                await Location.requestForegroundPermissionsAsync();
            }
        } catch { /* Shared check reports recovery state without losing saved location. */ }
        await check();
    }, [check]);
    return { state, retry, retrying };
}
