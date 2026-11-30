import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/** Catch up on inbox events missed while the native app/socket was suspended. */
export function useInboxResumeRefresh(connected: boolean, refresh: () => void) {
    const refreshRef = useRef(refresh);
    refreshRef.current = refresh;

    useEffect(() => {
        let previous = AppState.currentState;
        const subscription = AppState.addEventListener('change', state => {
            const resumed = state === 'active' && previous !== 'active';
            previous = state;
            if (resumed) refreshRef.current();
        });
        return () => subscription.remove();
    }, []);

    useEffect(() => {
        if (connected && AppState.currentState === 'active') refreshRef.current();
    }, [connected]);
}
