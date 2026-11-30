import { useAuthStore } from '@/store/authStore';
import { createContext, useContext } from 'react';
import type { VerificationGuardAction } from '@/lib/emailVerificationGate';
import { useEmailVerificationGateStore } from '@/store/emailVerificationGateStore';

export type { VerificationGuardAction } from '@/lib/emailVerificationGate';

export const EmailVerificationPresentationContext = createContext<((action: VerificationGuardAction) => void) | null>(null);

// Modal owners can close their native layer before navigating to Change email.
export const EmailVerificationNavigationContext = createContext<(() => void) | null>(null);

export function useEmailVerificationGuard() {
    const presentLocalGate = useContext(EmailVerificationPresentationContext);
    const user = useAuthStore((state) => state.user);
    const refreshUser = useAuthStore((state) => state.refreshUser);
    const emailVerified = Boolean(user?.email_verified ?? user?.emailVerified);

    const requireVerified = (action: VerificationGuardAction = 'profileActions') => {
        if (emailVerified) return true;

        if (presentLocalGate) presentLocalGate(action);
        else useEmailVerificationGateStore.getState().show(action);

        return false;
    };

    const refreshVerificationStatus = async () => {
        const res = await refreshUser();
        return Boolean(res.user?.email_verified ?? res.user?.emailVerified);
    };

    return {
        emailVerified,
        requireVerified,
        refreshVerificationStatus,
    };
}
