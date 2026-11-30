// Auth responses can contain a placeholder profile before Step 1 is saved.
// Step 1 supplies profileName only after successful profile creation. Do not
// require completed onboarding: the photo step needs gallery access before that.
export function canFetchOwnGallery(state: {
    isAuthenticated: boolean;
    user?: { profile?: Record<string, unknown> | null } | null;
}): boolean {
    const name = state.user?.profile?.profileName;
    return state.isAuthenticated && typeof name === 'string' && name.trim().length > 0;
}
