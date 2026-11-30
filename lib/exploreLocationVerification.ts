import { profileService } from './profileService';

// Only a preload hint. The shared refresh flow enforces the server deadline.
export async function hasRecentExploreLocationVerification(userId: string): Promise<boolean> {
    if (!userId) return false;
    try {
        const result = await profileService.fetchLocationVerification();
        return Boolean(result.success && result.data?.current_location?.place_id && result.data?.due === false);
    } catch { return false; }
}
