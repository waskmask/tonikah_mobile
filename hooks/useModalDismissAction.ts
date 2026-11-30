import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

/** Keep the modal mounted until native dismissal finishes, then run one action. */
export function useModalDismissAction() {
    const [closing, setClosing] = useState(false);
    const pending = useRef<(() => void) | null>(null);
    const finish = useCallback(() => {
        const action = pending.current;
        if (!action) return;
        pending.current = null;
        setClosing(false);
        action();
    }, []);
    const dismissThen = useCallback((action: () => void) => {
        if (pending.current) return;
        pending.current = action;
        setClosing(true);
    }, []);
    useEffect(() => {
        if (!closing || Platform.OS === 'ios') return;
        // Callers use animationType="none" for this Android dismissal.
        const frame = requestAnimationFrame(finish);
        return () => cancelAnimationFrame(frame);
    }, [closing, finish]);
    useEffect(() => () => { pending.current = null; }, []);
    return { closing, dismissThen, onDismiss: finish };
}
