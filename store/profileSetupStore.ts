import { create } from 'zustand';

interface ProfileData {
    [key: string]: any;
}

interface MasterdataItem {
    _id: string;
    name: string;
    description?: string;
    [key: string]: any;
}

interface ProfileSetupState {
    // Profile data accumulated across steps
    gender: string;
    profileData: ProfileData;

    sessionOwner: string | null;
    sessionId: number;
    saving: boolean;
    setSaving: (saving: boolean) => void;
    sessionStartStep: number;
    drafts: Record<string, any>;
    beginSession: (owner: string, profile: ProfileData) => void;
    setDraft: (key: string, value: any) => void;

    // Masterdata cache
    masterdata: Record<string, MasterdataItem[]>;

    // Actions
    setGender: (gender: string) => void;
    setProfileData: (data: ProfileData) => void;
    setMasterdata: (data: Record<string, MasterdataItem[]>) => void;
    reset: () => void;

    // Step detection: returns 1-10 for incomplete step, or 0 if all complete
    getIncompleteStep: (profile: ProfileData) => number;
}

export const useProfileSetupStore = create<ProfileSetupState>((set, get) => ({
    gender: '',
    profileData: {},
    sessionOwner: null,
    sessionId: 0,
    saving: false,
    setSaving: saving => set({ saving }),
    sessionStartStep: 2,
    drafts: {},
    beginSession: (owner, profile) => set({
        sessionOwner: owner, sessionId: get().sessionId + 1, sessionStartStep: Math.max(2, get().getIncompleteStep(profile)),
        saving: false, profileData: profile || {}, gender: profile?.gender || '', drafts: {}, masterdata: {},
    }),
    setDraft: (key, value) => set(state => ({ drafts: { ...state.drafts, [key]: value } })),
    masterdata: {},

    setGender: (gender) => set({ gender }),

    setProfileData: (data) =>
        set((state) => ({
            profileData: { ...state.profileData, ...data },
        })),

    setMasterdata: (data) =>
        set((state) => ({
            masterdata: { ...state.masterdata, ...data },
        })),

    reset: () => set({ saving: false, gender: '', profileData: {}, masterdata: {}, sessionOwner: null, sessionId: get().sessionId + 1, sessionStartStep: 2, drafts: {} }),

    getIncompleteStep: (profile: ProfileData) => {
        if (!profile) return 1;

        // Walk the fields in order to find the first empty required field
        // Field names match the API response (snake_case)
        if (!profile.profileName) return 1;
        const activeSetup = profile.newProfile !== false;
        if (!profile.mother_tongue || (activeSetup && (!profile.born_muslim || !profile.languages_spoken?.length
            || (profile.gender === 'female' && !profile.i_usually_dress)))) return 2;
        if (!profile.marital_status || (activeSetup && (!profile.have_children || !profile.wants_children
            || !profile.marriage_plan || !profile.relocation_plans))) return 3;
        if (!profile.height || (activeSetup && (!profile.height.value_id || !profile.complexion?.value_id
            || !profile.ethnic_group?.length || profile.ethnic_group.some((item: any) => !item?.value_id)))) return 4;
        if (!profile.education || !profile.occupation || (activeSetup && (!profile.education.value_id
            || !profile.occupation.value_id))) return 5;
        if (!profile.sect || (activeSetup && (!profile.sect.value_id || !profile.maslak?.value_id
            || !profile.is_practising || !profile.prayers))) return 6;
        if (!profile.smoking || (activeSetup && !profile.alcohol)) return 7;
        const location = profile.current_location;
        if (!location?.city || (activeSetup && (!location.place_id || !/^[A-Z]{2}$/.test(location.country || '')
            || location.geo?.coordinates?.length !== 2
            || !location.geo.coordinates.every((value: any) => typeof value === 'number' && Number.isFinite(value))))) return 8;
        if (!profile.profile_manager) return 9;
        if (profile.newProfile === true) return 10;

        return 0; // All complete
    },
}));
