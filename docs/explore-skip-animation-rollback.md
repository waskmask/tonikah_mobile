# Explore skip transition: test and rollback

23 November 2026. Local implementation; not published or device-verified.

The X button retains its existing feedback, then scrolls the current card upward
inside the measured deck viewport. The next card rises from below using the same
animation progress. The API still receives the existing `left` skip action.
Save, Undo, tap/swipe-up profile opening and verification gates retain their
existing behavior. Reduced Motion replaces the cards without the travel animation.

## Preview checks

- On iPhone and Android, tap X: no drawing over the header/action bar, no sideways
  rotation, no gap or flash when the next profile becomes active.
- Tap X repeatedly during animation: exactly one profile is skipped.
- Undo restores that profile; Save still behaves as before.
- Tap or swipe up to open the profile; horizontal drag does not skip/save.
- Check a final card, data refresh during an exit, failed skip rollback and
  Reduced Motion. Check small/large screens and after a window-size change.

Automated checks exercise halfway/end positions, stable profile identity,
double-tap locking, stale callbacks, Undo, reduced motion and the rollback switch.
They do not establish visual smoothness on a device.

## Rollback

In `components/explore/SwipeableDeck.tsx`, change:

```ts
const VERTICAL_SKIP_ENABLED = false;
```

This restores the previous sideways X transition without reverting other recent
Explore fixes. Run `npm run typecheck` and
`node scripts/test-explore-deck-handoff.cjs` (it exercises both switch settings).
Test in preview, then publish only
with explicit authorization. This is a source switch, not a remote feature flag:
already-installed clients need a new OTA and relaunch to receive the rollback.
Alternatively republish a verified previous update group for the same runtime and
channel, remembering that this also rolls back other changes in that update.
