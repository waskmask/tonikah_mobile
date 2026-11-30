import React, { useState, useCallback, useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { GradientButton } from '@/components/ui/GradientButton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { ProfileSetupHeader } from '@/components/ui/ProfileSetupHeader';
import { SingleSelectSheet, SelectOption } from '@/components/ui/SingleSelectSheet';
import { ErrorText, SelectField } from '@/components/ui/FormField';
import { useTheme } from '@/hooks/useTheme';
import { scale } from '@/hooks/useResponsive';
import { ProfileSetupTokens } from '@/constants/uiTokens';
import { profileService } from '@/lib/profileService';
import { useProfileSetupField } from '@/hooks/useProfileSetupField';
import { useProfileSetupStore } from '@/store/profileSetupStore';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/hooks/useToast';
import { GraduationCap, Briefcase } from '@/components/ui/icons/PhosphorCompat';
import { IdentificationBadge } from 'phosphor-react-native';
import { formatProfileOptionLabel } from '@/lib/profileOptionLabels';
import { apiMessage, translateDesignation } from '@/lib/profileDisplay';
import { useProfileSetupMasterdata } from '@/hooks/useProfileSetupMasterdata';

export default function Step5() {
    const { t, i18n } = useTranslation(['common', 'designations']);
    const { isDark } = useTheme();
    const { setProfileData, profileData, masterdata } = useProfileSetupStore();
    const iconColor = isDark ? '#B0B0B5' : '#7D7266';

    const [education, setEducation] = useProfileSetupField<string>('education', profileData.education?.value_id || '');
    const [occupation, setOccupation] = useProfileSetupField<string>('occupation', profileData.occupation?.value_id || '');
    const [designation, setDesignation] = useProfileSetupField<string>('designation', profileData.designation?.value_id || '');

    const [loading, setLoading] = useState(false);
    const [activeSheet, setActiveSheet] = useState<string | null>(null);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const educationRequest = useProfileSetupMasterdata('education');
    const occupationRequest = useProfileSetupMasterdata('occupation');
    const designationRequest = useProfileSetupMasterdata('designation');

    const toOpts = useCallback(
        (key: string): SelectOption[] =>
            (masterdata[key] || []).map((item: any) => {
                const rawLabel = item.label || item.name || item._id;
                const fallback = formatProfileOptionLabel(rawLabel, i18n.language);
                return {
                    // Keep API master-data IDs; translate only the visible label.
                    value: item._id || item.value_id,
                    label: key === 'occupation' || key === 'education'
                        ? t(rawLabel, { ns: 'common', defaultValue: fallback })
                        : key === 'designation'
                            ? translateDesignation(item, profileData.gender)
                            : fallback,
                };
            }),
        [masterdata, i18n.language, t, profileData.gender],
    );

    const getLabel = (v: string, opts: SelectOption[]) => opts.find((o) => o.value === v)?.label || '';

    const validate = (): boolean => {
        const e: Record<string, string> = {};
        if (!education) e.education = t('education_required', { defaultValue: 'Please select your education.' });
        if (!occupation) e.occupation = t('occupation_required', { defaultValue: 'Please select your occupation.' });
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
            // Company and annual income moved to edit-profile: both are optional
            // and sensitive, so they don't belong in the onboarding funnel.
            const payload: any = {
                education: { value_id: education },
                occupation: { value_id: occupation },
            };
            if (designation) payload.designation = { value_id: designation };

            const res = await profileService.updateProfile(payload);
            if (useProfileSetupStore.getState().sessionId !== session.sessionId) return;
            if (res.success) {
                setProfileData(payload);
                // Keep the cached /me user in sync so reload resumes correctly
                useAuthStore.getState().refreshUser().catch(() => { });
                router.push('/(profile-setup)/step6');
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

    const educationOpts = useMemo(() => toOpts('education'), [toOpts]);
    const occupationOpts = useMemo(() => toOpts('occupation'), [toOpts]);
    const designationOpts = useMemo(() => {
        const options = toOpts('designation');
        const locale = i18n.resolvedLanguage || i18n.language || 'en';
        if (locale.toLowerCase().split(/[-_]/)[0] === 'ar') return options;
        const collator = new Intl.Collator(locale, { usage: 'sort', sensitivity: 'base' });
        return options.sort((a, b) => collator.compare(a.label, b.label));
    }, [toOpts, i18n.resolvedLanguage, i18n.language]);

    return (
        <SafeAreaView className="flex-1 bg-brand-bg-primary">
            <ProgressBar currentStep={5} />
            <KeyboardAwareScrollView
                style={{ flex: 1 }}
                contentContainerStyle={ProfileSetupTokens.scrollContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                bottomOffset={scale(100)}
            >
                    <ProfileSetupHeader
                        step={5}
                        title={t('step_5.title', { defaultValue: 'Education and career' })}
                        subtitle={t('step_5.subtitle', { defaultValue: 'Highlight academic background and current job details.' })}
                    />

                    <SelectField required value={education ? getLabel(education, educationOpts) : ''} placeholder={t('select_education', { defaultValue: 'Select education' })} onPress={() => setActiveSheet('education')} icon={<GraduationCap size={scale(18)} color={iconColor} />} hasError={!!errors.education} />
                    {errors.education && <ErrorText text={errors.education} />}

                    <SelectField required value={occupation ? getLabel(occupation, occupationOpts) : ''} placeholder={t('select_occupation', { defaultValue: 'Select occupation' })} onPress={() => setActiveSheet('occupation')} icon={<Briefcase size={scale(18)} color={iconColor} />} hasError={!!errors.occupation} />
                    {errors.occupation && <ErrorText text={errors.occupation} />}

                    <SelectField value={designation ? getLabel(designation, designationOpts) : ''} placeholder={t('designation', { defaultValue: 'Designation' })} onPress={() => setActiveSheet('designation')} icon={<IdentificationBadge size={scale(18)} color={iconColor} />} hasError={!!errors.designation} />
                    {errors.designation && <ErrorText text={errors.designation} />}
            </KeyboardAwareScrollView>

            <View style={styles.footer}><GradientButton title={t('continue', { defaultValue: 'Continue' })} onPress={handleSubmit} loading={loading} disabled={loading} widthMode="full" height={40} textSize={15} /></View>

            <SingleSelectSheet {...educationRequest} visible={activeSheet === 'education'} onClose={() => setActiveSheet(null)} onSelect={(v) => { setEducation(v); setErrors((e) => ({ ...e, education: '' })); }} options={educationOpts} selected={education} title={t('education', { defaultValue: 'Education' })} presentation="sheet" />
            <SingleSelectSheet {...occupationRequest} visible={activeSheet === 'occupation'} onClose={() => setActiveSheet(null)} onSelect={(v) => { setOccupation(v); setErrors((e) => ({ ...e, occupation: '' })); }} options={occupationOpts} selected={occupation} title={t('occupation', { defaultValue: 'Occupation' })} presentation="sheet" />
            <SingleSelectSheet {...designationRequest} visible={activeSheet === 'designation'} onClose={() => setActiveSheet(null)} onSelect={(v) => { setDesignation(v); setErrors((e) => ({ ...e, designation: '' })); }} options={designationOpts} selected={designation} title={t('designation', { defaultValue: 'Designation' })} searchEnabled searchPlaceholder={t('common:search', { defaultValue: 'Search' })} />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({ footer: { padding: scale(20), paddingBottom: scale(10) } });
