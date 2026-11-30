import { useCallback, useEffect, useRef } from 'react';
import { router, useNavigationContainerRef } from 'expo-router';
import { useRootAppMenu } from '@/components/app/RootAppMenuDrawer';
import { useAuthStore } from '@/store/authStore';

type RouteState = {
    index?: number;
    routes: readonly { name: string; state?: RouteState }[];
};

export function useProfileTabPress() {
    const navigation = useNavigationContainerRef();
    const closeMenu = useRootAppMenu()?.closeMenu;
    const accountId = useAuthStore(state => state.user?._id);
    const pendingFrame = useRef<number | null>(null);
    const cancelPending = useCallback(() => {
        if (pendingFrame.current !== null) cancelAnimationFrame(pendingFrame.current);
        pendingFrame.current = null;
    }, []);

    useEffect(() => cancelPending, [accountId, cancelPending]);

    return useCallback((tabName: string, prevented = false) => {
        cancelPending();
        if (prevented || tabName !== '(profile)') return;
        // Native tabs dispatch JUMP_TO after emitting tabPress. Let that finish
        // before targeting the child stack, and ignore a superseded selection.
        pendingFrame.current = requestAnimationFrame(() => {
            pendingFrame.current = null;
            if (!navigation.isReady()) return;
            let state: RouteState | undefined = navigation.getRootState();
            let inProfile = false;
            let leaf = '';
            while (state) {
                const route: RouteState['routes'][number] | undefined = state.routes[state.index ?? 0];
                if (!route) return;
                if (route.name === '(profile)') inProfile = true;
                leaf = route.name;
                state = route.state;
            }
            if (!inProfile || leaf === 'profile') return;
            closeMenu?.();
            // Pop to the existing profile screen (preserving its instance), or
            // replace the menu screen if this stack was entered without it.
            router.dismissTo('/(tabs)/(main)/(profile)/profile');
        });
    }, [cancelPending, navigation, closeMenu]);
}
