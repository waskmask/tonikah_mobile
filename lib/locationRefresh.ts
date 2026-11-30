import * as Location from 'expo-location';
import { profileService, getLocationEditVersion } from './profileService';
import { useAuthStore } from '@/store/authStore';
import { resolvedLocation } from './locationResolution';

export type LocationRefreshState = 'ready' | 'permission_denied' | 'services_disabled' | 'location_unavailable' | 'network_error';
const pending = new Map<string, Promise<LocationRefreshState>>();
export const hasSavedLocation = (profile: any) => Boolean(profile?.current_location?.place_id &&
    profile.current_location.city && profile.current_location.country);

async function bounded<T>(request: Promise<T>): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([request, new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error('location_timeout')), 12000);
        })]);
    } finally { if (timer) clearTimeout(timer); }
}

// Consult server before GPS: every device uses the same deadline.
export function refreshSavedLocation(): Promise<LocationRefreshState> {
    const userId = String(useAuthStore.getState().user?._id || '');
    if (!userId) return Promise.resolve('network_error');
    const version = getLocationEditVersion();
    const key = userId + ':' + version;
    const existing = pending.get(key);
    if (existing) return existing;
    const current = () => String(useAuthStore.getState().user?._id || '') === userId && getLocationEditVersion() === version;
    const apply = (data: any) => {
        if (current() && data?.current_location) {
            const saved = useAuthStore.getState().user?.profile?.current_location;
            if (JSON.stringify(saved) !== JSON.stringify(data.current_location)) {
                useAuthStore.getState().patchUserProfile({ current_location: data.current_location });
            }
        }
    };
    const request = (async (): Promise<LocationRefreshState> => {
        try {
            const status = await profileService.fetchLocationVerification();
            if (!current() || !status.success || !status.data) return 'network_error';
            const data = status.data as any;
            apply(data);
            if (!data.due && hasSavedLocation({ current_location: data.current_location })) return 'ready';
            if (!await Location.hasServicesEnabledAsync()) return 'services_disabled';
            if (!current()) return 'network_error';
            const permission = await Location.getForegroundPermissionsAsync();
            if (!current()) return 'network_error';
            if (permission.status !== Location.PermissionStatus.GRANTED) return 'permission_denied';
            let position: Location.LocationObject | null;
            try {
                position = await bounded(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
            } catch {
                position = await bounded(Location.getLastKnownPositionAsync({ maxAge: 2 * 60 * 1000, requiredAccuracy: 5000 }));
            }
            if (!current()) return 'network_error';
            if (!position) return 'location_unavailable';
            const reverse = await profileService.fetchPlaceReverse(position.coords.latitude, position.coords.longitude, 'en');
            if (!current()) return 'network_error';
            const location = resolvedLocation(reverse.data);
            if (!reverse.success || !location) return 'network_error';
            // The server compares place IDs and only touches verification time if unchanged.
            const result = await profileService.verifyLocation({ current_location: location, verifiedAt: data.verifiedAt });
            if (!current() || !result.success || !result.data) return 'network_error';
            apply(result.data);
            return 'ready';
        } catch { return 'network_error'; }
    })().finally(() => { pending.delete(key); });
    pending.set(key, request);
    return request;
}
