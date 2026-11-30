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
import { Ruler, Palette, Users2 } from '@/components/ui/icons/PhosphorCompat';
import { formatProfileOptionLabel } from '@/lib/profileOptionLabels';
import { apiMessage } from '@/lib/profileDisplay';
import { useProfileSetupMasterdata } from '@/hooks/useProfileSetupMasterdata';

export default function Step4() {
    const { t, i18n } = useTranslation(['common', 'ethnic_group']);
    const { isDark } = useTheme();
    const { setProfileData, profileData, masterdata } = useProfileSetupStore();
    const iconColor = isDark ? '#B0B0B5' : '#7D7266';

    const [height, setHeight] = useProfileSetupField<string>('height', profileData.height?.value_id || '');
    const [complexion, setComplexion] = useProfileSetupField<string>('complexion', profileData.complexion?.value_id || '');
    const [ethnicGroup, setEthnicGroup] = useProfileSetupField<string[]>('ethnic_group', (profileData.ethnic_group || []).map((item: any) => item.value_id).filter(Boolean));

    const [loading, setLoading] = useState(false);
    const [activeSheet, setActiveSheet] = useState<string | null>(null);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const heightRequest = useProfileSetupMasterdata('height');
    const complexionRequest = useProfileSetupMasterdata('complexion');
    const ethnicRequest = useProfileSetupMasterdata('ethnic_group');

    const toOpts = (key: string): SelectOption[] =>
        (masterdata[key] || []).map((item: any) => {
            const rawLabel = item.label || item.name || item._id;
            const fallback = formatProfileOptionLabel(rawLabel, i18n.language);
            // Translate display labels only; the API resolves the original ID.
            const label = key === 'complexion'
                ? t(rawLabel, { ns: 'common', defaultValue: fallback })
                : key === 'ethnic_group'
                    ? t(rawLabel, { ns: 'ethnic_group', defaultValue: fallback })
                    : fallback;
            return {
                value: item._id || item.value_id,
                label,
                description: item.description,
            };
        });

    const getLabel = (v: string, opts: SelectOption[]) => opts.find((o) => o.value === v)?.label || '';

    const validate = (): boolean => {
        const e: Record<string, string> = {};
        const required = t('common:validation_required', { defaultValue: 'Required' });
        if (!height) e.height = required;
        if (!complexion) e.complexion = required;
        if (ethnicGroup.length === 0) e.ethnicGroup = required;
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
                height: { value_id: height },
                complexion: { value_id: complexion },
                ethnic_group: ethnicGroup.map((id) => ({ value_id: id })),
            };
            const res = await profileService.updateProfile(payload);
            if (useProfileSetupStore.getState().sessionId !== session.sessionId) return;
            if (res.success) {
                setProfileData(payload);
                // Keep the cached /me user in sync so reload resumes correctly
                useAuthStore.getState().refreshUser().catch(() => { });
                router.push('/(profile-setup)/step5');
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

    const heightOpts = toOpts('height');
    const complexionOpts = toOpts('complexion');
    const ethnicOpts = toOpts('ethnic_group');

    return (
        <SafeAreaView className="flex-1 bg-brand-bg-primary">
            <ProgressBar currentStep={4} />
            <KeyboardAwareScrollView

                style={{ flex: 1 }}

                contentContainerStyle={ProfileSetupTokens.scrollContent}

                keyboardShouldPersistTaps="handled"

                showsVerticalScrollIndicator={false}

                bottomOffset={scale(100)}

            >
                    <ProfileSetupHeader
                        step={4}
                        title={t('common:step_4.title', { defaultValue: 'Appearance' })}
                        subtitle={t('common:step_4.subtitle', { defaultValue: 'These details help others understand physical attributes respectfully.' })}
                    />

                    <SelectField required value={height ? getLabel(height, heightOpts) : ''} placeholder={t('common:select_height', { defaultValue: 'Select height' })} onPress={() => setActiveSheet('height')} icon={<Ruler size={scale(18)} color={iconColor} />} hasError={!!errors.height} />
                    {errors.height && <ErrorText text={errors.height} />}

                    <SelectField required value={complexion ? getLabel(complexion, complexionOpts) : ''} placeholder={t('common:select_complexion', { defaultValue: 'Select complexion' })} onPress={() => setActiveSheet('complexion')} icon={<Palette size={scale(18)} color={iconColor} />} hasError={!!errors.complexion} />
                    {errors.complexion && <ErrorText text={errors.complexion} />}

                    <SelectField required value={ethnicGroup.length > 0 ? ethnicGroup.map((e) => getLabel(e, ethnicOpts)).join(', ') : ''} placeholder={t('common:select_limit_2_ethnicity', { defaultValue: 'Select ethnic group (max 2)' })} onPress={() => setActiveSheet('ethnic')} icon={<Users2 size={scale(18)} color={iconColor} />} hasError={!!errors.ethnicGroup} />
                    {errors.ethnicGroup && <ErrorText text={errors.ethnicGroup} />}            </KeyboardAwareScrollView>

            <View style={styles.footer}><GradientButton title={t('common:continue', { defaultValue: 'Continue' })} onPress={handleSubmit} loading={loading} disabled={loading} widthMode="full" height={40} textSize={15} /></View>

            <SingleSelectSheet {...heightRequest} visible={activeSheet === 'height'} onClose={() => setActiveSheet(null)} onSelect={(v) => { setHeight(v); setErrors((e) => ({ ...e, height: '' })); }} options={heightOpts} selected={height} title={t('common:height', { defaultValue: 'Height' })} searchEnabled searchPlaceholder={t('common:search', { defaultValue: 'Search' })} />
            <SingleSelectSheet {...complexionRequest} visible={activeSheet === 'complexion'} onClose={() => setActiveSheet(null)} onSelect={(v) => { setComplexion(v); setErrors((e) => ({ ...e, complexion: '' })); }} options={complexionOpts} selected={complexion} title={t('common:complexion', { defaultValue: 'Complexion' })} />
            <MultiSelectSheet {...ethnicRequest} drawerAnimation="slide" visible={activeSheet === 'ethnic'} onClose={() => setActiveSheet(null)} onConfirm={(v) => { setEthnicGroup(v); setErrors((e) => ({ ...e, ethnicGroup: '' })); }} options={ethnicOpts} selected={ethnicGroup} title={t('common:ethnic_group', { defaultValue: 'Ethnic group' })} maxSelections={2} searchEnabled searchPlaceholder={t('common:search', { defaultValue: 'Search' })} />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({ footer: { padding: scale(20), paddingBottom: scale(10) } });
