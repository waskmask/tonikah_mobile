import React, { useState, useMemo } from 'react';
import { View, ScrollView, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { GradientButton } from '@/components/ui/GradientButton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { ProfileSetupHeader } from '@/components/ui/ProfileSetupHeader';
import { SingleSelectSheet, SelectOption } from '@/components/ui/SingleSelectSheet';
import { MultiSelectSheet } from '@/components/ui/MultiSelectSheet';
import { FieldLabel, ErrorText, SelectField } from '@/components/ui/FormField';
import { useTheme } from '@/hooks/useTheme';
import { scale } from '@/hooks/useResponsive';
import { ProfileSetupTokens } from '@/constants/uiTokens';
import { profileService } from '@/lib/profileService';
import { useProfileSetupField } from '@/hooks/useProfileSetupField';
import { useProfileSetupStore } from '@/store/profileSetupStore';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/hooks/useToast';
import { Languages, Mic, ShieldCheck, Shirt } from '@/components/ui/icons/PhosphorCompat';
import { LANGUAGE_OPTIONS } from '@/constants/profileOptions';
import { formatProfileOptionLabel } from '@/lib/profileOptionLabels';
import { apiMessage } from '@/lib/profileDisplay';

export default function Step2() {
    const { t, i18n } = useTranslation(['common', 'languages']);
    const { isDark } = useTheme();
    const { gender, setProfileData, profileData } = useProfileSetupStore();

    const [motherTongue, setMotherTongue] = useProfileSetupField<string>('mother_tongue', profileData.mother_tongue || '');
    const [bornMuslim, setBornMuslim] = useProfileSetupField<string>('born_muslim', profileData.born_muslim || '');
    const [languagesSpoken, setLanguagesSpoken] = useProfileSetupField<string[]>('languages_spoken', profileData.languages_spoken || []);
    const [dress, setDress] = useProfileSetupField<string>('i_usually_dress', profileData.i_usually_dress || '');

    const [loading, setLoading] = useState(false);
    const [showMotherTongueSheet, setShowMotherTongueSheet] = useState(false);
    const [showBornMuslimSheet, setShowBornMuslimSheet] = useState(false);
    const [showLanguagesSheet, setShowLanguagesSheet] = useState(false);
    const [showDressSheet, setShowDressSheet] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const isFemale = gender === 'female';
    const iconColor = isDark ? '#B0B0B5' : '#7D7266';

    const languageOptions = useMemo(() => {
        return LANGUAGE_OPTIONS.map((key) => ({
            value: key,
            label: formatProfileOptionLabel(
                t(`languages:${key}`, { defaultValue: key.replace(/_/g, ' ') }),
                i18n.language
            ),
        })).sort((a, b) => a.label.localeCompare(b.label));
    }, [t, i18n.language]);

    const bornMuslimOptions: SelectOption[] = [
        { value: 'muslim_by_birth', label: t('common:muslim_by_birth') },
        { value: 'convert_revert', label: t('common:converted_reverted') },
    ];

    const dressOptions: SelectOption[] = [
        { value: 'hijab', label: t('common:hijab') },
        { value: 'jilbab_abaya_hijab', label: t('common:jilbab_abaya_hijab') },
        { value: 'hijab_niqab', label: t('common:hijab_niqab') },
        { value: 'modest_clothing', label: t('common:modest_clothing') },
        { value: 'western_secular', label: t('common:western_secular') },
        { value: 'no_religious_dress', label: t('common:no_religious_dress') },
    ];

    const validate = (): boolean => {
        const required = t('common:validation_required', { defaultValue: 'Required' });
        const e: Record<string, string> = {};
        if (!motherTongue) e.motherTongue = required;
        if (!bornMuslim) e.bornMuslim = required;
        if (languagesSpoken.length === 0) e.languagesSpoken = required;
        if (isFemale && !dress) e.dress = required;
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
            const payload: any = {
                mother_tongue: motherTongue,
                born_muslim: bornMuslim,
                languages_spoken: languagesSpoken,
            };
            if (isFemale && dress) payload.i_usually_dress = dress;

            const res = await profileService.updateProfile(payload);
            if (useProfileSetupStore.getState().sessionId !== session.sessionId) return;
            if (res.success) {
                setProfileData(payload);
                // Keep the cached /me user in sync so reload resumes correctly
                useAuthStore.getState().refreshUser().catch(() => { });
                router.push('/(profile-setup)/step3');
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
            <ProgressBar currentStep={2} />
            <KeyboardAwareScrollView

                style={{ flex: 1 }}

                contentContainerStyle={ProfileSetupTokens.scrollContent}

                keyboardShouldPersistTaps="handled"

                showsVerticalScrollIndicator={false}

                bottomOffset={scale(100)}

            >
                    <ProfileSetupHeader
                        step={2}
                        title={t('common:profile_personal_cultural', { defaultValue: 'Personal and cultural background' })}
                        subtitle={t('common:step_2.subtitle', { defaultValue: 'Tell us more about your cultural identity, language skills, and preferences.' })}
                    />

                    <SelectField required value={motherTongue ? getLabel(motherTongue, languageOptions) : ''} placeholder={t('common:mother_tongue', { defaultValue: 'Mother tongue' })} onPress={() => setShowMotherTongueSheet(true)} icon={<Mic size={scale(18)} color={iconColor} />} hasError={!!errors.motherTongue} />
                    {errors.motherTongue && <ErrorText text={errors.motherTongue} />}

                    <SelectField required value={bornMuslim ? getLabel(bornMuslim, bornMuslimOptions) : ''} placeholder={t('common:born_muslim', { defaultValue: 'Born Muslim?' })} onPress={() => setShowBornMuslimSheet(true)} icon={<ShieldCheck size={scale(18)} color={iconColor} />} hasError={!!errors.bornMuslim} />
                    {errors.bornMuslim && <ErrorText text={errors.bornMuslim} />}

                    <SelectField required value={languagesSpoken.length > 0 ? languagesSpoken.map((l) => getLabel(l, languageOptions)).join(', ') : ''} placeholder={t('common:select_limit_5_languages', { defaultValue: 'Select languages (max 5)' })} onPress={() => setShowLanguagesSheet(true)} icon={<Languages size={scale(18)} color={iconColor} />} hasError={!!errors.languagesSpoken} />
                    {errors.languagesSpoken && <ErrorText text={errors.languagesSpoken} />}

                    {isFemale && (
                        <>
                            <SelectField required value={dress ? getLabel(dress, dressOptions) : ''} placeholder={t('common:i_usually_dress', { defaultValue: 'How do you usually dress?' })} onPress={() => setShowDressSheet(true)} icon={<Shirt size={scale(18)} color={iconColor} />} hasError={!!errors.dress} />
                            {errors.dress && <ErrorText text={errors.dress} />}
                        </>
                    )}            </KeyboardAwareScrollView>

            <View style={styles.footer}><GradientButton title={t('common:continue', { defaultValue: 'Continue' })} onPress={handleSubmit} loading={loading} disabled={loading} widthMode="full" height={40} textSize={15} /></View>

            <SingleSelectSheet visible={showMotherTongueSheet} onClose={() => setShowMotherTongueSheet(false)} onSelect={(v) => { setMotherTongue(v); setErrors((e) => ({ ...e, motherTongue: '' })); }} options={languageOptions} selected={motherTongue} title={t('common:mother_tongue', { defaultValue: 'Mother tongue' })} searchEnabled searchPlaceholder={t('common:search', { defaultValue: 'Search' })} />
            <SingleSelectSheet visible={showBornMuslimSheet} onClose={() => setShowBornMuslimSheet(false)} onSelect={(v) => { setBornMuslim(v); setErrors((e) => ({ ...e, bornMuslim: '' })); }} options={bornMuslimOptions} selected={bornMuslim} title={t('common:born_muslim', { defaultValue: 'Born Muslim?' })} />
            <MultiSelectSheet visible={showLanguagesSheet} onClose={() => setShowLanguagesSheet(false)} onConfirm={(v) => { setLanguagesSpoken(v); setErrors((e) => ({ ...e, languagesSpoken: '' })); }} options={languageOptions} selected={languagesSpoken} title={t('common:languages_spoken', { defaultValue: 'Languages spoken' })} maxSelections={5} searchEnabled searchPlaceholder={t('common:search', { defaultValue: 'Search' })} />
            {isFemale && <SingleSelectSheet visible={showDressSheet} onClose={() => setShowDressSheet(false)} onSelect={(v) => { setDress(v); setErrors((e) => ({ ...e, dress: '' })); }} options={dressOptions} selected={dress} title={t('common:i_usually_dress', { defaultValue: 'How do you usually dress?' })} />}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({ footer: { padding: scale(20), paddingBottom: scale(10) } });
