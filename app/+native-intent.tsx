/** Only the dedicated entry link is rewritten; OAuth and existing deep links pass through. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
    try {
        const host = process.env.EXPO_PUBLIC_APP_ENV === 'prod'
            ? 'www.tonikah.com'
            : 'dev.tonikah.com';
        const url = new URL(path, `https://${host}`);
        if (url.protocol === 'https:' && url.host === host &&
            (url.pathname === '/open' || url.pathname === '/open/')) {
            // Drop arbitrary query parameters. Index owns session restoration and onboarding.
            return '/';
        }
    } catch {
        // Never throw while the OS is opening the app.
    }
    return path;
}
