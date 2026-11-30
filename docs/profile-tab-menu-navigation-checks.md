# Profile tab after menu navigation

26 November 2026 — local implementation; device verification pending.

Profile tab presses explicitly dismiss to the existing profile screen after the
native tab selection finishes. Native automatic pop-to-root is disabled only on
the Profile trigger to avoid competing transitions. Drawer destinations, close
sequencing, Language returnTo, back buttons and swipe gestures are unchanged.
Already being on Profile is a no-op; the editor is not reset. Rapid selection of
another tab cancels pending work. No route-wide redirect or navigator reset is used.

Automated coverage: Profile press scheduling/cancellation and drawer isolation;
existing menu, language-return and navigation-diagnostic regression scripts.

Before production OTA, verify on iOS and Android:

- [ ] Cold start Explore -> menu -> Language -> bottom Profile opens profile.
- [ ] Repeat with Settings, nested account settings, blocked users and Partner Preference.
- [ ] Repeated Profile taps stay on profile without toggling old menu screens.
- [ ] Switch to Messages/Activities then Profile; it opens profile.
- [ ] Menu -> Language -> Back still returns to the originating page.
- [ ] Drawer close button, backdrop, Android Back and reopening still work.
- [ ] Language changes (including Arabic RTL) preserve labels and navigation.
- [ ] Existing profile drafts survive switching tabs and opening/closing menu pages.
- [ ] Rapid Profile then another tab does not redirect back to Profile.

This is a JavaScript-only change. It has not been published or device-verified.

## Drawer touch targets and iOS handoff

26 November 2026: burger and close controls now have actual minimum 48x48 touch
targets, retaining icon size, with stronger pressed feedback. Menu-row feedback
is also clearer. The iOS modal retains its content while fading out instead of
removing it at the start of dismissal. That content has pointer events and
accessibility disabled until it is removed on native onDismiss. Navigation still
waits for onDismiss; no timeout or early push bypasses native dismissal. Android
still removes content immediately and navigates after its next frame.

This improves visual continuity, not the native fade duration. No device timing
improvement is claimed until measured.

- [ ] Tap near the edges of burger/close targets on small and large phones.
- [ ] iOS: Language/Settings row visibly fades with the drawer, then opens once.
- [ ] Rapid double taps do not duplicate navigation or leave an invisible blocker.
- [ ] Android: link opening remains immediate; backdrop and Back still close.
- [ ] Check Arabic RTL, dark theme and VoiceOver/TalkBack after dismissal.

Burger/close alignment: drawer header now uses the same header height and edge
padding as the app headers, and its close target matches the burger target size
and trailing margin. Back-title pages keep their chevron inset while matching the
menu-side padding to the other headers.

- [ ] On Explore, Activities, own Profile and menu pages, tap the burger and then
      the same screen position to close. Check iOS/Android and Arabic RTL.
