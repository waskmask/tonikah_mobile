import { useCallback, useEffect, useRef, useState } from 'react';
import { profileService } from '@/lib/profileService';
import { useProfileSetupStore } from '@/store/profileSetupStore';

type ProfileMasterdataField = 'height' | 'complexion' | 'ethnic_group'
    | 'education' | 'occupation' | 'designation' | 'sect' | 'maslak' | 'following';

/** Independent requests preserve successful lists when another request fails. */
export function useProfileSetupMasterdata(field: ProfileMasterdataField) {
    const [state, setState] = useState(() => ({
        loading: !useProfileSetupStore.getState().masterdata[field]?.length,
        error: false,
    }));
    const generation = useRef(0);
    const pending = useRef<number | null>(null);

    const load = useCallback(async () => {
        if (pending.current !== null) return;
        const request = ++generation.current;
        pending.current = request;
        setState({ loading: true, error: false });
        try {
            const response = await profileService.fetchMasterdata(field);
            if (generation.current !== request) return;
            // API failures can be returned as data rather than thrown exceptions.
            if (!response.success || !Array.isArray(response.data) || !response.data.length) {
                setState({ loading: false, error: true });
                return;
            }
            useProfileSetupStore.getState().setMasterdata({ [field]: response.data });
            setState({ loading: false, error: false });
        } catch {
            if (generation.current === request) setState({ loading: false, error: true });
        } finally {
            if (pending.current === request) pending.current = null;
        }
    }, [field]);

    useEffect(() => {
        if (!useProfileSetupStore.getState().masterdata[field]?.length) void load();
        else setState({ loading: false, error: false });
        return () => {
            // Ignore late results after leaving the screen (including effect replay).
            generation.current++;
            pending.current = null;
        };
    }, [field, load]);

    return { ...state, onRetry: load };
}
