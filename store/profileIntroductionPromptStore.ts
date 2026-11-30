import { create } from 'zustand';

// A one-time completion event, not a recurring prompt on app startup.
export const useProfileIntroductionPromptStore = create<{
    owner: string | null;
    show: (owner: string) => void;
    dismiss: (owner: string) => boolean;
}>((set, get) => ({
    owner: null,
    show: (owner) => set({ owner }),
    dismiss: (owner) => {
        if (get().owner !== owner) return false;
        set({ owner: null });
        return true;
    },
}));
