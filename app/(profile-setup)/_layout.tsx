import { useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { Redirect, Stack, router, useSegments } from 'expo-router';
import type { Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/hooks/useTheme';
import { useLanguage } from '@/hooks/useLanguage';
import { useAuthStore } from '@/store/authStore';
import { useProfileSetupStore } from '@/store/profileSetupStore';
import { authService } from '@/lib/authService';
import { AppLoadingScreen } from '@/components/app/AppLoadingScreen';
import { Text } from '@/components/ui/Text';
import { GradientButton } from '@/components/ui/GradientButton';

export default function ProfileSetupLayout() {
    const { isDark } = useTheme();
    const { isRTL } = useLanguage();
    const { t } = useTranslation('common');
    const segments = useSegments();
    const owner = useAuthStore(state => state.isAuthenticated ? String(state.user?._id || '') : '');
    const saving = useProfileSetupStore(state => state.saving);
    const floor = useProfileSetupStore(state => state.sessionStartStep);
    const savedName = useProfileSetupStore(state => state.profileData.profileName);
    const [attempt, setAttempt] = useState(0);
    const [boot, setBoot] = useState<{ owner: string; target: number; error: boolean } | null>(null);
    const [entered, setEntered] = useState(false);
    const currentStep = Number(String(segments[segments.length - 1]).replace('step', ''));

    useEffect(() => {
        if (!owner) return;
        let cancelled = false;
        setBoot(null);
        setEntered(false);
        // Fetch independently of cached login data: another device may have saved more steps.
        void authService.me().then(result => {
            if (cancelled || String(useAuthStore.getState().user?._id || '') !== owner) return;
            if (!result.success || !result.user || String(result.user._id) !== owner) {
                setBoot({ owner, target: 0, error: true });
                return;
            }
            useAuthStore.getState().setUser(result.user);
            const profile = result.user.profile || {};
            useProfileSetupStore.getState().beginSession(owner, profile);
            setBoot({ owner, target: useProfileSetupStore.getState().getIncompleteStep(profile), error: false });
        }).catch(() => {
            if (!cancelled) setBoot({ owner, target: 0, error: true });
        });
        return () => {
            cancelled = true;
            if (useProfileSetupStore.getState().sessionOwner === owner) useProfileSetupStore.getState().reset();
        };
    }, [owner, attempt]);

    useEffect(() => {
        if (boot?.owner === owner && !boot.error && currentStep === boot.target) setEntered(true);
    }, [boot, owner, currentStep]);

    useEffect(() => {
        const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
            if (saving || !entered || currentStep <= floor) return true;
            if (router.canGoBack()) router.back();
            return true;
        });
        return () => subscription.remove();
    }, [entered, currentStep, floor, saving]);

    if (!owner) return <Redirect href="/(auth)/login" />;
    if (!boot || boot.owner !== owner) return <AppLoadingScreen />;
    if (boot.error) return (
        <View className="flex-1 bg-brand-bg-primary" style={{ justifyContent: 'center', padding: 24, gap: 16 }}>
            <Text align="center">{t('network_error')}</Text>
            <GradientButton title={t('btn_try_again')} onPress={() => setAttempt(value => value + 1)} />
        </View>
    );
    if (boot.target === 0) return <Redirect href="/search" />;
    if (!entered && currentStep !== boot.target) return <Redirect href={`/(profile-setup)/step${boot.target}` as Href} />;
    // Step 1 creates immutable basics. The session boundary never moves forward on save.
    if (entered && ((currentStep === 1 && savedName) || (currentStep > 1 && currentStep < floor))) {
        return <Redirect href={`/(profile-setup)/step${floor}` as Href} />;
    }

    return (
        <Stack
            screenOptions={{
                headerShown: false,
                animation: isRTL ? 'slide_from_left' : 'slide_from_right',
                contentStyle: { backgroundColor: isDark ? '#101011' : '#FFFFFF' },
            }}
        >
            {Array.from({ length: 10 }, (_, index) => index + 1).map(step => (
                <Stack.Screen key={step} name={`step${step}`} options={{ gestureEnabled: step > floor && !saving }} />
            ))}
        </Stack>
    );
}
