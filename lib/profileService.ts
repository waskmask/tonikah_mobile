import { api, ApiResponse } from './api';

let locationEditVersion = 0;
export const getLocationEditVersion = () => locationEditVersion;

function logLocationDeadline(source: string, result: ApiResponse) {
    if (!__DEV__) return;
    const verifiedAt = result.data?.verifiedAt;
    const verifiedMs = verifiedAt ? Date.parse(verifiedAt) : NaN;
    const deadline = Number.isFinite(verifiedMs) ? new Date(verifiedMs + 24 * 60 * 60 * 1000) : null;
    console.info('[Location 24h]', {
        source,
        success: result.success,
        verifiedAt: verifiedAt || null,
        nextAutomaticCheckAt: deadline?.toISOString() || null,
        nextAutomaticCheckLocal: deadline?.toLocaleString() || null,
        due: result.data?.due ?? null,
    });
}

// Profile API service
export const profileService = {
    fetchLocationVerification: async (): Promise<ApiResponse> => {
        const result = await api.get('/profile/location-verification');
        logLocationDeadline('automatic-status', result);
        return result;
    },
    verifyLocation: async (data: object): Promise<ApiResponse> => {
        const result = await api.post('/profile/location-verification', data);
        logLocationDeadline('automatic-verification', result);
        return result;
    },
    // Fetch current user profile (mobile lane)
    fetchMe: (): Promise<ApiResponse> => api.get('/app-user/mobile/me'),

    fetchProfileCompletion: (): Promise<ApiResponse> => api.get('/app-user/profile-completion'),

    // Lightweight owner summary (avatar URLs + completion) for chrome like the tab bar
    fetchMySummary: (): Promise<ApiResponse> => api.get('/users/me/summary'),

    // Create profile (Step 1 only)
    createProfile: (data: object): Promise<ApiResponse> => api.post('/profile/new', data),

    // Update profile (Steps 2-10)
    updateProfile: async (data: object): Promise<ApiResponse> => {
        const editsLocation = Object.prototype.hasOwnProperty.call(data, 'current_location');
        if (editsLocation) locationEditVersion++;
        try {
            const result = await api.patch('/profile/update', data);
            if (__DEV__ && editsLocation) {
                console.info('[Location 24h]', { source: 'manual-save', success: result.success });
                if (result.success) {
                    // Diagnostics only: do not delay navigation or change save success.
                    void api.get('/profile/location-verification')
                        .then((status) => logLocationDeadline('after-manual-save', status))
                        .catch(() => console.info('[Location 24h]', { source: 'after-manual-save', statusReadFailed: true }));
                }
            }
            return result;
        }
        finally { if (editsLocation) locationEditVersion++; }
    },

    saveHobbies: (valueIds: string[]): Promise<ApiResponse> =>
        api.post('/profile/hobbies', { value_ids: valueIds }),

    saveFaithInDailyLife: (valueIds: string[]): Promise<ApiResponse> =>
        api.post('/profile/faith_in_daily_life', { value_ids: valueIds }),

    fetchPartnerPreference: (): Promise<ApiResponse> =>
        api.get('/profile/partner-preference'),

    savePartnerPreference: (data: object): Promise<ApiResponse> =>
        api.patch('/profile/partner-preference', data),

    // Masterdata endpoints
    fetchMasterdata: (type: string): Promise<ApiResponse> => api.get(`/masterdata/${type}`),
    fetchMasterdataVersion: (): Promise<ApiResponse> => api.get('/masterdata/version'),

    // Google Places endpoints through the backend proxy.
    fetchPlaceAutocomplete: (input: string, language = 'en'): Promise<ApiResponse> =>
        api.get(`/profile/places/autocomplete?input=${encodeURIComponent(input)}&language=${encodeURIComponent(language)}`),

    fetchPlaceDetails: (placeId: string, language = 'en'): Promise<ApiResponse> =>
        api.get(`/profile/places/details?place_id=${encodeURIComponent(placeId)}&language=${encodeURIComponent(language)}`),

    fetchPlaceReverse: (lat: number, lng: number, language = 'en'): Promise<ApiResponse> =>
        api.get(`/profile/places/reverse?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}&language=${encodeURIComponent(language)}`),
};
