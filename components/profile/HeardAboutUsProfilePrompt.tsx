import React, { useEffect, useRef, useState } from 'react';
import { authService } from '@/lib/authService';
import { useAuthStore } from '@/store/authStore';
import { useProfileIntroductionPromptStore } from '@/store/profileIntroductionPromptStore';
import { HeardAboutUsSheet } from '@/components/settings/HeardAboutUsSettingsPrompt';

export function HeardAboutUsProfilePrompt({ available }: { available: boolean }) {
    const userId = useAuthStore(state => state.user?._id);
    const introductionOwner = useProfileIntroductionPromptStore(state => state.owner);
    const [openOwner, setOpenOwner] = useState<string | null>(null);
    const presentedOwners = useRef(new Set<string>());

    useEffect(() => {
        if (!available || !userId || introductionOwner === userId) return;
        const cached = useAuthStore.getState().user;
        if (cached?.heard_about_us_answered || cached?.heard_about_us_dismissed_at || presentedOwners.current.has(userId)) {
            if (__DEV__) console.info('[Profile survey] skipped: already answered or shown');
            return;
        }
        let cancelled = false;
        // Wait for the profile navigation transition before opening a native modal.
        const timer = setTimeout(() => {
            void (async () => {
                const isCurrent = () => !cancelled && useAuthStore.getState().user?._id === userId;
                try {
                    // Check server state, including answers made on the website/another device.
                    const response = await authService.me();
                    const user = response.user;
                    if (!isCurrent() || !response.success || user?._id !== userId
                        || !user.profile?.profileName || user.profile.newProfile !== false
                        || user.heard_about_us_answered || user.heard_about_us
                        || user.heard_about_us_answered_at || user.heard_about_us_dismissed_at) {
                        if (__DEV__) console.info('[Profile survey] skipped', {
                            current: isCurrent(), success: response.success,
                            completed: user?.profile?.newProfile === false,
                            answered: Boolean(user?.heard_about_us_answered || user?.heard_about_us || user?.heard_about_us_answered_at),
                            previouslyShown: Boolean(user?.heard_about_us_dismissed_at),
                        });
                        return;
                    }

                    setOpenOwner(userId);
                } catch {
                    // An optional survey must never prevent using the profile.
                }
            })();
        }, 500);
        return () => { cancelled = true; clearTimeout(timer); setOpenOwner(null); };
    }, [available, userId, introductionOwner]);

    if (!available || !userId || openOwner !== userId || introductionOwner === userId) return null;
    return <HeardAboutUsSheet
        key={userId}
        open
        onPresented={() => {
            if (useAuthStore.getState().user?._id !== userId || presentedOwners.current.has(userId)) return;
            presentedOwners.current.add(userId);
            if (__DEV__) console.info('[Profile survey] shown');
            // Only consume the prompt after the native modal actually appears.
            const current = useAuthStore.getState().user;
            useAuthStore.getState().setUser({ ...current!, heard_about_us_dismissed_at: new Date().toISOString() });
            void authService.dismissHeardAboutUs().then(result => {
                const latest = useAuthStore.getState().user;
                if (latest?._id !== userId || !result.success) return;
                useAuthStore.getState().setUser({ ...latest,
                    heard_about_us_dismissed_at: result.heard_about_us_dismissed_at || latest.heard_about_us_dismissed_at,
                });
            }).catch(() => { /* Local shown state still prevents repeated prompts on this device. */ });
        }}
        onClose={() => setOpenOwner(null)}
        onAnswered={() => {
            setOpenOwner(null);
            const current = useAuthStore.getState().user;
            if (current?._id === userId) {
                useAuthStore.getState().setUser({ ...current, heard_about_us_answered: true });
            }
        }}
    />;
}
