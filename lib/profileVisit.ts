// Only show recorded visits inside the activity retention window.
export function isRecentProfileVisit(value: unknown, now = Date.now()): boolean {
    if (typeof value !== 'string' || !value.trim()) return false;
    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp) && timestamp <= now && timestamp >= now - 7 * 24 * 60 * 60 * 1000;
}
