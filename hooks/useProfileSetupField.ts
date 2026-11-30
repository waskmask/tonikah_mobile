import { useCallback } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { useProfileSetupStore } from '@/store/profileSetupStore';

// Drafts live only for this onboarding session. Only successful saves update profileData.
export function useProfileSetupField<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
    const sessionId = useProfileSetupStore(state => state.sessionId);
    const draft = useProfileSetupStore(state => state.drafts[key]);
    const value = draft === undefined ? initial : draft as T;
    const setValue = useCallback<Dispatch<SetStateAction<T>>>((next) => {
        const store = useProfileSetupStore.getState();
        if (store.sessionId !== sessionId) return;
        const current = store.drafts[key] === undefined ? initial : store.drafts[key] as T;
        store.setDraft(key, typeof next === 'function' ? (next as (value: T) => T)(current) : next);
    }, [key, initial, sessionId]);
    return [value, setValue];
}
