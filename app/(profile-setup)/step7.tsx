import React, { useState } from 'react';
import { View, ScrollView, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { GradientButton } from '@/components/ui/GradientButton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { ProfileSetupHeader } from '@/components/ui/ProfileSetupHeader';
import { SingleSelectSheet, SelectOption } from '@/components/ui/SingleSelectSheet';
import { FieldLabel, ErrorText, SelectField } from '@/components/ui/FormField';
import { useTheme } from '@/hooks/useTheme';
import { scale } from '@/hooks/useResponsive';
import { ProfileSetupTokens } from '@/constants/uiTokens';
import { profileService } from '@/lib/profileService';
import { useProfileSetupField } from '@/hooks/useProfileSetupField';
import { useProfileSetupStore } from '@/store/profileSetupStore';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/hooks/useToast';
import { Cigarette, Wine } from '@/components/ui/icons/PhosphorCompat';
import { apiMessage } from '@/lib/profileDisplay';

export default function Step7() {
    const { t } = useTranslation('common');
    const { isDark } = useTheme();
    const { setProfileData, profileData } = useProfileSetupStore();
    const iconColor = isDark ? '#B0B0B5' : '#7D7266';

    const [smoking, setSmoking] = useProfileSetupField<string>('smoking', profileData.smoking || '');
    const [alcohol, setAlcohol] = useProfileSetupField<string>('alcohol', profileData.alcohol || '');

    const [loading, setLoading] = useState(false);
    const [activeSheet, setActiveSheet] = useState<string | null>(null);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const smokingOptions: SelectOption[] = [
        { value: 'never_smoke', label: t('never_smoke', { defaultValue: 'Never smoke' }) },
        { value: 'quit_smoking', label: t('quit_smoking', { defaultValue: 'Quit smoking' }) },
        { value: 'occasionally_smokes', label: t('occasionally_smokes', { defaultValue: 'Occasionally smokes' }) },
        { value: 'smokes_regularly', label: t('smokes_regularly', { defaultValue: 'Smokes regularly' }) },
        { value: 'trying_to_quit', label: t('trying_to_quit', { defaultValue: 'Trying to quit' }) },
    ];

    const alcoholOptions: SelectOption[] = [
        { value: 'never_drinks', label: t('never_drinks', { defaultValue: 'Never drinks alcohol' }) },
        { value: 'drinks_alcohol', label: t('drinks_alcohol', { defaultValue: 'Drinks alcohol' }) },
        { value: 'quit_alcohol', label: t('quit_alcohol', { defaultValue: 'Quit drinking' }) },
    ];

    const validate = (): boolean => {
        const e: Record<string, string> = {};
        if (!smoking) e.smoking = t('smoking_required');
        if (!alcohol) e.alcohol = t('alcohol_required');
        setErrors(e);
        return Object.keys(e).length === 0;
    };

    const handleSubmit = async () => {
        if (!validate()) return;
        const session = useProfileSetupStore.getState();
        if (session.saving) return;
        session.setSaving(true);
        setLoading(true);
        try {
            const payload = { smoking, alcohol };
            const res = await profileService.updateProfile(payload);
            if (useProfileSetupStore.getState().sessionId !== session.sessionId) return;
            if (res.success) {
                setProfileData(payload);
                // Keep the cached /me user in sync so reload resumes correctly
                useAuthStore.getState().refreshUser().catch(() => { });
                router.push('/(profile-setup)/step8');
            } else {
                toast.show(apiMessage(res.message || 'server_error_default'), 'error');
            }
        } catch {
            toast.show(apiMessage('server_error_default'), 'error');
        } finally {
            if (useProfileSetupStore.getState().sessionId === session.sessionId) session.setSaving(false);
            setLoading(false);
        }
    };

    const getLabel = (v: string, opts: SelectOption[]) => opts.find((o) => o.value === v)?.label || '';

    return (
        <SafeAreaView className="flex-1 bg-brand-bg-primary">
            <ProgressBar currentStep={7} />
            <KeyboardAwareScrollView

                style={{ flex: 1 }}

                contentContainerStyle={ProfileSetupTokens.scrollContent}

                keyboardShouldPersistTaps="handled"

                showsVerticalScrollIndicator={false}

                bottomOffset={scale(100)}

            >
                    <ProfileSetupHeader
                        step={7}
                        title={t('step_7.title', { defaultValue: 'Lifestyle & habits' })}
                        subtitle={t('step_7.subtitle', { defaultValue: 'Help others understand your day-to-day habits and choices.' })}
                    />

                    <SelectField required value={smoking ? getLabel(smoking, smokingOptions) : ''} placeholder={t('smoking')} onPress={() => setActiveSheet('smoking')} icon={<Cigarette size={scale(18)} color={iconColor} />} hasError={!!errors.smoking} />
                    {errors.smoking && <ErrorText text={errors.smoking} />}

                    <SelectField required value={alcohol ? getLabel(alcohol, alcoholOptions) : ''} placeholder={t('alcohol')} onPress={() => setActiveSheet('alcohol')} icon={<Wine size={scale(18)} color={iconColor} />} hasError={!!errors.alcohol} />
                    {errors.alcohol && <ErrorText text={errors.alcohol} />}            </KeyboardAwareScrollView>

            <View style={styles.footer}><GradientButton title={t('continue', { defaultValue: 'Continue' })} onPress={handleSubmit} loading={loading} disabled={loading} widthMode="full" height={40} textSize={15} /></View>

            <SingleSelectSheet visible={activeSheet === 'smoking'} onClose={() => setActiveSheet(null)} onSelect={(v) => { setSmoking(v); setErrors((e) => ({ ...e, smoking: '' })); }} options={smokingOptions} selected={smoking} title={t('smoking')} />
            <SingleSelectSheet visible={activeSheet === 'alcohol'} onClose={() => setActiveSheet(null)} onSelect={(v) => { setAlcohol(v); setErrors((e) => ({ ...e, alcohol: '' })); }} options={alcoholOptions} selected={alcohol} title={t('alcohol')} />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({ footer: { padding: scale(20), paddingBottom: scale(10) } });
