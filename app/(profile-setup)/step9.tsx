import React, { useState } from 'react';
import { View, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/ui/Text';
import { GradientButton } from '@/components/ui/GradientButton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { ProfileSetupHeader } from '@/components/ui/ProfileSetupHeader';
import { useColors } from '@/hooks/useColors';
import { useHaptics } from '@/hooks/useHaptics';
import { useLanguage } from '@/hooks/useLanguage';
import { scale } from '@/hooks/useResponsive';
import { ProfileSetupTokens } from '@/constants/uiTokens';
import { profileService } from '@/lib/profileService';
import { useProfileSetupField } from '@/hooks/useProfileSetupField';
import { useProfileSetupStore } from '@/store/profileSetupStore';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/hooks/useToast';

const PROFILE_MANAGER_OPTIONS = [
    'self',
    'father',
    'mother',
    'brother',
    'sister',
    'relative',
    'friend',
] as const;

type ProfileManagerOption = (typeof PROFILE_MANAGER_OPTIONS)[number];

function isProfileManagerOption(value: string): value is ProfileManagerOption {
    return PROFILE_MANAGER_OPTIONS.includes(value as ProfileManagerOption);
}

export default function Step9() {
    const { t } = useTranslation('common');
    const palette = useColors();
    const { isRTL } = useLanguage();
    const { lightImpact } = useHaptics();
    const { setProfileData, profileData } = useProfileSetupStore();

    const [profileManager, setProfileManager] = useProfileSetupField<string>('profile_manager', profileData.profile_manager || '');
    const [loading, setLoading] = useState(false);

    const handleSelect = (value: ProfileManagerOption) => {
        lightImpact();
        setProfileManager(value);
    };

    const handleSubmit = async () => {
        if (!isProfileManagerOption(profileManager)) return;
        const session = useProfileSetupStore.getState();
        if (session.saving) return;
        session.setSaving(true);
        setLoading(true);
        try {
            const payload = { profile_manager: profileManager };
            const res = await profileService.updateProfile(payload);
            if (useProfileSetupStore.getState().sessionId !== session.sessionId) return;
            if (res.success) {
                setProfileData(payload);
                // Keep the cached /me user in sync so reload resumes correctly
                useAuthStore.getState().refreshUser().catch(() => { });
                router.push('/(profile-setup)/step10');
            } else {
                toast.show(res.message || t('server_error_default', { defaultValue: 'Failed to update' }), 'error');
            }
        } catch {
            toast.show(t('server_error_default', { defaultValue: 'Something went wrong' }), 'error');
        } finally {
            if (useProfileSetupStore.getState().sessionId === session.sessionId) session.setSaving(false);
            setLoading(false);
        }
    };

    return (
        <SafeAreaView className="flex-1 bg-brand-bg-primary">
            <ProgressBar currentStep={9} />
            <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={[ProfileSetupTokens.scrollContent, styles.scrollContent]}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                contentInsetAdjustmentBehavior="never"
            >
                    <ProfileSetupHeader
                        step={9}
                        title={t('profile_m_title', { defaultValue: 'Who is creating this profile?' })}
                        subtitle={t('profile_m_desc', { defaultValue: 'Let us know who is operating this profile — yourself or someone on your behalf.' })}
                    />

                    {PROFILE_MANAGER_OPTIONS.map((value, index) => {
                        const isActive = profileManager === value;
                        return (
                            <Pressable
                                key={value}
                                onPress={() => handleSelect(value)}
                                accessibilityRole="radio"
                                accessibilityState={{ checked: isActive }}
                                accessibilityLabel={`${t(value)}. ${t(`pm_${value}_desc`)}`}
                                style={[
                                    styles.option,
                                    index === PROFILE_MANAGER_OPTIONS.length - 1 && styles.lastOption,
                                    {
                                        direction: isRTL ? 'rtl' : 'ltr',
                                        backgroundColor: isActive
                                            ? palette.chrome.common.primaryTint
                                            : palette.chrome.common.subtleSurface,
                                    },
                                ]}
                            >
                                <Text
                                    variant="body"
                                    className="font-body-medium"
                                    style={{
                                        fontSize: scale(15),
                                        textAlign: isRTL ? 'right' : 'left',
                                        color: isActive ? palette.chrome.primary : palette.brand.text.body,
                                    }}
                                >
                                    {t(value)}
                                </Text>
                                <Text
                                    variant="body-sm"
                                    style={{
                                        color: palette.brand.text.muted,
                                        marginTop: scale(3),
                                        fontSize: scale(12),
                                        textAlign: isRTL ? 'right' : 'left',
                                    }}
                                >
                                    {t(`pm_${value}_desc`)}
                                </Text>
                            </Pressable>
                        );
                    })}
            </ScrollView>

            <View style={styles.footer}>
                <GradientButton
                    title={t('continue', { defaultValue: 'Continue' })}
                    onPress={handleSubmit}
                    loading={loading}
                    disabled={loading || !profileManager}
                    widthMode="full"
                    height={40}
                    textSize={15}
                />
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    // Footer is outside the scroll view; SafeAreaView owns the device bottom inset.
    scrollContent: { paddingBottom: 30 },
    footer: { paddingHorizontal: scale(20), paddingTop: 12, paddingBottom: scale(10) },
    lastOption: { marginBottom: 0 },
    option: {
        borderRadius: scale(16),
        paddingHorizontal: scale(14),
        paddingVertical: scale(12),
        marginBottom: scale(10),
    },
});
