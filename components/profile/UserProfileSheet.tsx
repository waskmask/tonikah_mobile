import React, { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { useModalDismissAction } from '@/hooks/useModalDismissAction';
import { useAuthStore } from '@/store/authStore';
import { Modal, Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { UserProfileView, UserProfileViewProps } from '@/components/profile/UserProfileView';
import { ToastProvider } from '@/hooks/useToast';
import { useColors } from '@/hooks/useColors';
import { PUBLIC_PROFILE_DETAIL_STALE_TIME_MS, queryClient } from '@/lib/queryClient';
import { queryKeys } from '@/lib/queryKeys';
import { scale } from '@/hooks/useResponsive';
import { EmailVerificationNavigationContext, EmailVerificationPresentationContext } from '@/hooks/useEmailVerificationGuard';
import { EmailVerificationModal } from '@/components/app/EmailVerificationModal';
import { VERIFICATION_GATE_COPY, type VerificationGuardAction } from '@/lib/emailVerificationGate';
import { t } from '@/lib/profileDisplay';

type UserProfileSheetProps = Omit<UserProfileViewProps, 'mode' | 'showClose'> & {
    visible: boolean;
};

export function UserProfileSheet({
    visible,
    userId,
    initialProfile,
    onClose,
    ...profileProps
}: UserProfileSheetProps) {
    const dismissal = useModalDismissAction();
    const emailVerified = useAuthStore(state => Boolean(state.user?.email_verified ?? state.user?.emailVerified));
    const changeEmail = () => dismissal.dismissThen(() => {
        onClose?.();
        router.push('/change-email' as any);
    });
    const resolvedUserId = userId || initialProfile?.id || initialProfile?._id || '';
    const [contentReady, setContentReady] = useState(false);
    const [verificationAction, setVerificationAction] = useState<VerificationGuardAction | null>(null);
    const gateVisible = Boolean(verificationAction) && !emailVerified;
    const verificationCopy = verificationAction ? VERIFICATION_GATE_COPY[verificationAction] : null;
    useEffect(() => { setVerificationAction(null); }, [visible, resolvedUserId]);
    const backgroundColor = useColors().brand.bg.surface;

    useEffect(() => {
        if (!visible || !resolvedUserId) {
            setContentReady(false);
            return;
        }

        const cached = queryClient.getQueryState<any>(queryKeys.profile.detail(String(resolvedUserId)));
        if (!cached?.data || cached.data.privacy === 'private' || cached.isInvalidated
            || Date.now() - cached.dataUpdatedAt >= PUBLIC_PROFILE_DETAIL_STALE_TIME_MS) return;

        const frame = requestAnimationFrame(() => setContentReady(true));
        return () => cancelAnimationFrame(frame);
    }, [resolvedUserId, visible]);

    return (
        <Modal
            visible={visible && Boolean(resolvedUserId) && !dismissal.closing}
            onDismiss={dismissal.onDismiss}
            animationType={dismissal.closing && Platform.OS !== 'ios' ? 'none' : 'slide'}
            presentationStyle="fullScreen"
            statusBarTranslucent
            navigationBarTranslucent
            onRequestClose={gateVisible ? () => setVerificationAction(null) : onClose}
            onShow={() => setContentReady(true)}
        >
            {visible && resolvedUserId ? (
                <GestureHandlerRootView style={{ flex: 1, backgroundColor }}>
                    <View style={{ flex: 1 }} accessibilityElementsHidden={gateVisible}
                        importantForAccessibility={gateVisible ? 'no-hide-descendants' : 'auto'}>
                    <EmailVerificationNavigationContext.Provider value={changeEmail}>
                    <EmailVerificationPresentationContext.Provider value={setVerificationAction}>
                    <UserProfileView
                        {...profileProps}
                        userId={String(resolvedUserId)}
                        initialProfile={initialProfile}
                        mode="modal"
                        showClose
                        previewOnly={!contentReady}
                        onClose={onClose}
                    />
                    </EmailVerificationPresentationContext.Provider>
                    </EmailVerificationNavigationContext.Provider>
                    </View>
                    {contentReady ? <ToastProvider topOffset={scale(52)} /> : null}
                    <EmailVerificationModal
                        embedded
                        visible={gateVisible}
                        title={verificationCopy ? t(verificationCopy.title, verificationCopy.titleFallback) : ''}
                        message={verificationCopy ? t(verificationCopy.message, verificationCopy.messageFallback) : ''}
                        onDismiss={() => setVerificationAction(null)}
                        onChangeEmail={changeEmail}
                    />
                </GestureHandlerRootView>
            ) : null}
        </Modal>
    );
}
