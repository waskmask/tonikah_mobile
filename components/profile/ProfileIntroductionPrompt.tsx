import React from 'react';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ConfirmSheet } from '@/components/ui/ConfirmSheet';
import { useAuthStore } from '@/store/authStore';
import { useProfileIntroductionPromptStore } from '@/store/profileIntroductionPromptStore';

export function ProfileIntroductionPrompt({ available }: { available: boolean }) {
    const { t } = useTranslation('common');
    const userId = useAuthStore(state => state.user?._id);
    const owner = useProfileIntroductionPromptStore(state => state.owner);
    if (!available || !owner || owner !== userId) return null;
    const dismiss = () => { useProfileIntroductionPromptStore.getState().dismiss(owner); };
    const edit = () => {
        if (useAuthStore.getState().user?._id !== owner) return;
        if (useProfileIntroductionPromptStore.getState().dismiss(owner)) router.navigate('/(tabs)/(main)/(profile)/profile');
    };
    return <ConfirmSheet
        visible
        compact
        dismissOnBackdropPress={false}
        title={t('profile_intro_prompt_title')}
        message={t('profile_intro_prompt_message')}
        confirmLabel={t('profile_intro_prompt_add')}
        cancelLabel={t('profile_intro_prompt_browse')}
        onConfirm={edit}
        onCancel={dismiss}
        onClose={dismiss}
    />;
}
