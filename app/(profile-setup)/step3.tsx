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
import { Baby, CalendarHeart, Plane } from '@/components/ui/icons/PhosphorCompat';
import { SketchLogo } from 'phosphor-react-native';
import { BabyCarriage as Pram } from '@/components/ui/icons/BabyCarriage';
import { apiMessage } from '@/lib/profileDisplay';

export default function Step3() {
    const { t } = useTranslation('common');
    const { isDark } = useTheme();
    const { gender, setProfileData, profileData } = useProfileSetupStore();
    const iconColor = isDark ? '#B0B0B5' : '#7D7266';

    const [maritalStatus, setMaritalStatus] = useProfileSetupField<string>('marital_status', profileData.marital_status || '');
    const [hasChildren, setHasChildren] = useProfileSetupField<string>('have_children', profileData.have_children || '');
    const [wantsChildren, setWantsChildren] = useProfileSetupField<string>('wants_children', profileData.wants_children || '');
    const [marriagePlan, setMarriagePlan] = useProfileSetupField<string>('marriage_plan', profileData.marriage_plan || '');
    const [relocationPlan, setRelocationPlan] = useProfileSetupField<string>('relocation_plans', profileData.relocation_plans || '');

    const [loading, setLoading] = useState(false);
    const [activeSheet, setActiveSheet] = useState<string | null>(null);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const maritalOptions: SelectOption[] = [
        { value: 'never_married', label: t('step_3.never_married') },
        { value: 'divorced', label: t('step_3.divorced') },
        { value: 'separated', label: t('step_3.separated') },
        { value: 'widowed', label: t('step_3.widowed', { defaultValue: 'Widowed' }) },
        { value: 'annulled', label: t('step_3.annulled') },
        { value: 'married', label: t('step_3.married') },
    ].filter((option) => option.value !== 'married' || gender === 'male');

    const childrenOptions: SelectOption[] = [
        { value: 'no_children', label: t('step_3.no_children') },
        { value: 'has_children', label: t('step_3.has_children') },
    ];

    const wantsChildrenOptions: SelectOption[] = [
        { value: 'wants_children', label: t('step_3.wants_children') },
        { value: 'does_not_want_children', label: t('step_3.does_not_want_children') },
        { value: 'open_to_have_children', label: t('step_3.open_to_have_children') },
        { value: 'no_preference', label: t('step_3.no_preference') },
    ];

    const marriagePlanOptions: SelectOption[] = [
        { value: 'as_soon_possible', label: t('step_3.as_soon_possible') },
        { value: 'three_to_six_months', label: t('step_3.three_to_six_months') },
        { value: 'six_months_to_one_year', label: t('step_3.six_months_to_one_year') },
    ];

    const relocationOptions: SelectOption[] = [
        { value: 'open_to_relocate', label: t('step_3.open_to_relocate') },
        { value: 'not_open_to_relocate', label: t('step_3.not_open_to_relocate') },
        { value: 'not_sure_yet', label: t('step_3.not_sure_yet') },
    ];

    const fields = [
        { key: 'maritalStatus', label: t('step_3.marital_status'), value: maritalStatus, options: maritalOptions, sheet: 'marital', icon: <SketchLogo size={scale(18)} color={iconColor} /> },
        { key: 'hasChildren', label: t('step_3.has_children_label'), value: hasChildren, options: childrenOptions, sheet: 'children', icon: <Baby size={scale(18)} color={iconColor} /> },
        { key: 'wantsChildren', label: t('step_3.wants_children_label'), value: wantsChildren, options: wantsChildrenOptions, sheet: 'wantsChildren', icon: <Pram size={scale(18)} color={iconColor} /> },
        { key: 'marriagePlan', label: t('step_3.whats_marriage_plan'), value: marriagePlan, options: marriagePlanOptions, sheet: 'marriagePlan', icon: <CalendarHeart size={scale(18)} color={iconColor} /> },
        { key: 'relocationPlan', label: t('step_3.relocation_label'), value: relocationPlan, options: relocationOptions, sheet: 'relocation', icon: <Plane size={scale(18)} color={iconColor} /> },
    ];

    const setters: Record<string, (v: string) => void> = {
        maritalStatus: setMaritalStatus,
        hasChildren: setHasChildren,
        wantsChildren: setWantsChildren,
        marriagePlan: setMarriagePlan,
        relocationPlan: setRelocationPlan,
    };

    const validate = (): boolean => {
        const e: Record<string, string> = {};
        const required = t('common:validation_required', { defaultValue: 'Required' });
        if (!maritalStatus) e.maritalStatus = required;
        if (!hasChildren) e.hasChildren = required;
        if (!wantsChildren) e.wantsChildren = required;
        if (!marriagePlan) e.marriagePlan = required;
        if (!relocationPlan) e.relocationPlan = required;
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
            const payload = {
                marital_status: maritalStatus,
                have_children: hasChildren,
                wants_children: wantsChildren,
                marriage_plan: marriagePlan,
                relocation_plans: relocationPlan,
            };
            const res = await profileService.updateProfile(payload);
            if (useProfileSetupStore.getState().sessionId !== session.sessionId) return;
            if (res.success) {
                setProfileData(payload);
                // Keep the cached /me user in sync so reload resumes correctly
                useAuthStore.getState().refreshUser().catch(() => { });
                router.push('/(profile-setup)/step4');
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

    return (
        <SafeAreaView className="flex-1 bg-brand-bg-primary">
            <ProgressBar currentStep={3} />
            <KeyboardAwareScrollView

                style={{ flex: 1 }}

                contentContainerStyle={ProfileSetupTokens.scrollContent}

                keyboardShouldPersistTaps="handled"

                showsVerticalScrollIndicator={false}

                bottomOffset={scale(100)}

            >
                    <ProfileSetupHeader
                        step={3}
                        title={t('step_3.title', { defaultValue: 'Relationship status' })}
                        subtitle={t('step_3.subtitle', { defaultValue: 'Please select the option that best describes your current relationship status.' })}
                    />

                    {fields.map((field) => (
                        <View key={field.key}>
                            <SelectField required
                                value={field.value ? field.options.find((o) => o.value === field.value)?.label || '' : ''}
                                placeholder={field.label}
                                onPress={() => setActiveSheet(field.sheet)}
                                icon={field.icon}
                                hasError={!!errors[field.key]}
                            />
                            {errors[field.key] && <ErrorText text={errors[field.key]} />}
                        </View>
                    ))}            </KeyboardAwareScrollView>

            <View style={styles.footer}><GradientButton title={t('continue', { defaultValue: 'Continue' })} onPress={handleSubmit} loading={loading} disabled={loading} widthMode="full" height={40} textSize={15} /></View>

            {fields.map((field) => (
                <SingleSelectSheet key={field.sheet} visible={activeSheet === field.sheet} onClose={() => setActiveSheet(null)} onSelect={(v) => { setters[field.key](v); setErrors((e) => ({ ...e, [field.key]: '' })); }} options={field.options} selected={field.value} title={field.label} />
            ))}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({ footer: { padding: scale(20), paddingBottom: scale(10) } });
