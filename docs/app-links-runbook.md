# Visit toNikah: verified HTTPS app links

Implemented locally; requires website configuration, new native builds and device testing.

## Links and scope

- Production: https://www.tonikah.com/open
- Development/preview (APP_ENV=dev): https://dev.tonikah.com/open
- Only /open and /open/ are associated. Do not use the redirecting apex hostname.
- RN rewrites this entry to /, retaining normal session restoration, login and onboarding.
- Without app interception the website redirects to /app/explore, using existing web auth.
- /apps continues to open stores. Email verification, payments, unsubscribe and other URLs
  retain their existing handling. Existing custom-scheme links are not rewritten.
- Query parameters are not used to select arbitrary native destinations.

## Website configuration (Next.js)

Set these server environment variables separately on the production and development deployments:

- MOBILE_APPLE_APP_ID: the signed RN app's application-identifier, e.g.
  APPIDPREFIX.com.tonikah.app. Confirm the prefix from the provisioning profile/Apple
  account; do not copy the admin Flutter app ID. The prefix is commonly the Team ID.
- MOBILE_ANDROID_SHA256_FINGERPRINTS: comma-separated colon-delimited SHA-256
  certificate fingerprints. For Play-installed apps use the **Play app signing**
  certificate, not the upload certificate. Development/internal APKs may have a
  different signing certificate; configure that on the development website.

These are public identifiers, not private keys. Missing/malformed values return 503
instead of publishing fake association data.

Deploy Next.js first. Verify both endpoints on each host return 200 JSON directly,
without login, locale redirects, deployment protection or an apex redirect:

```bash
curl -i https://www.tonikah.com/.well-known/apple-app-site-association
curl -i https://www.tonikah.com/.well-known/assetlinks.json
curl -I https://www.tonikah.com/open
```

## Native builds and release

Enable Associated Domains for the RN Apple App ID and ensure signing profiles include
the entitlement. EAS must regenerate a profile if its capabilities are stale.
Build new iOS and Android binaries: an OTA cannot add these native declarations.
Use the next release version/runtime according to the existing release runbooks;
do not mix native-dependency changes into an older runtime's OTA.

Production build config uses www.tonikah.com; all other environments use dev.tonikah.com.
Keep EXPO_PUBLIC_APP_ENV consistent between the binary and later OTA updates.
Native folders are generated and excluded from EAS uploads. A local native build needs
prebuild regeneration before it can include the new settings.

Do not install production and dev builds with this same bundle/package ID expecting
both to coexist; the installed build determines the associated host.

## Device checks before changing campaign links

1. Tap /open in an actual email on iPhone and Android with the new app installed,
   both cold and already open. Complete account should reach Explore.
2. Logged-out account must reach login/onboarding; incomplete account must resume setup.
3. Without the app, and on desktop, verify web login/Explore. No redirect loop or store jump.
4. Verify /apps, OAuth login, email confirmation, membership return and unsubscribe remain intact.
5. Test from real Gmail/Apple Mail clients. Link tracking wrappers and embedded browsers
   can prevent OS interception; disable click tracking for the CTA if necessary.
   Safari same-domain navigation, typing a URL and user link preferences may keep links on web.
6. On Android check `adb shell pm get-app-links com.tonikah.app` for domain verification.
   On iOS allow Apple's association cache to refresh; reinstall the new build if needed.

Only after these checks change the country-digest CTA to **Visit toNikah** and its URL
to the configured frontend origin + /open. Existing installed versions may use web fallback.
No email campaign URLs were switched as part of this setup.

References:
- https://docs.expo.dev/linking/ios-universal-links/
- https://docs.expo.dev/linking/android-app-links/
- https://docs.expo.dev/router/advanced/native-intent/
