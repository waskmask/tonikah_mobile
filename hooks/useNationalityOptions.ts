import { useCallback, useEffect, useRef, useState } from 'react';
import { buildNationalityOptions } from '@/lib/nationalityOptions';
import { translateNationality } from '@/lib/profileDisplay';
import { scheduleIdleWork } from '@/lib/idleWork';

type Options = ReturnType<typeof buildNationalityOptions>;
const EMPTY: Options = [];

/** Only public option labels are cached; confirmed selections remain in the caller. */
export function useNationalityOptions(open: boolean, language: string) {
    const cache = useRef(new Map<string, Options>());
    const [revision, setRevision] = useState(0);
    const [failedLanguage, setFailedLanguage] = useState<string | null>(null);
    const retry = useCallback(() => { setFailedLanguage(null); setRevision(value => value + 1); }, []);

    useEffect(() => {
        if (!open || cache.current.has(language)) return;
        let cancelled = false;
        let secondFrame: number | undefined;
        let cancelIdle: (() => void) | undefined;
        // Let the drawer and its loading state paint before preparing choices.
        const firstFrame = requestAnimationFrame(() => {
            secondFrame = requestAnimationFrame(() => {
                cancelIdle = scheduleIdleWork(() => {
                    if (cancelled) return;
                    try {
                        const options = buildNationalityOptions(language, translateNationality);
                        if (cancelled) return;
                        cache.current.set(language, options);
                        setFailedLanguage(null);
                        setRevision(value => value + 1);
                    } catch {
                        if (!cancelled) setFailedLanguage(language);
                    }
                });
            });
        });
        return () => {
            cancelled = true;
            cancelAnimationFrame(firstFrame);
            if (secondFrame !== undefined) cancelAnimationFrame(secondFrame);
            cancelIdle?.();
        };
    }, [open, language, revision]);

    const options = cache.current.get(language);
    const error = !options && failedLanguage === language;
    return { options: options || EMPTY, loading: open && !options && !error, error, retry };
}
