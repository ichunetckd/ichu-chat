# ICHU LIVE — Current UI Integration Map

**Status:** Read-only source inspection; no application code changed.
**Branch:** `feature/ichu-live-foundation`
**Inspected source:** current `main` snapshot copied into this isolated branch.

## Existing navigation structure

- `index.html` contains a top `.quick-actions.whatsapp-tabs` navigation with `data-tab` buttons for chats, groups, status, and calls.
- The same file contains a fixed `#bottomNav.bottom-nav` with another set of `data-tab` buttons for the same four tabs.
- The delegated click handler in `app.js` finds any `[data-tab]` button, calls `showTab(name)`, and then runs tab-specific loaders for status, calls, and profile.
- `showTab()` currently toggles only `chatsTab`, `groupsTab`, `statusTab`, `callsTab`, and `profileTab`; it also updates the active state on every `[data-tab]` control.
- `applyLanguage()` localizes tab labels from the selected language dictionary using each button's `data-tab` key.
- `style.css` already defines the fixed bottom navigation and mobile sizing rules.

## Safest integration points

1. **View container:** add a sibling `<div id="liveTab" class="tab-content hidden">` alongside the existing tab containers inside `#homeScreen`. Do not nest it inside `#chatsTab`.
2. **Navigation:** add a single LIVE button to the bottom navigation, with a `data-tab="live"` attribute and a localized label. Before changing navigation, reconcile the existing top quick-actions row with the user's preference for a clean bottom-only navigation; do not introduce a third navigation row.
3. **Tab state:** extend `showTab()`'s allow-listed tab names to include `live`. Keep the existing delegated handler and avoid adding a second click listener.
4. **Localization:** add the LIVE label and all hub copy to the five existing locale dictionaries (Malayalam, English, Arabic, Hindi, Urdu); preserve RTL behavior for Arabic and Urdu.
5. **Styling:** scope all new styles under `#liveTab` / `.ichu-live-*`; do not broadly override existing `.bottom-nav`, chat, status, or call styles.
6. **Data boundary:** first UI prototype must use clearly labelled static demo content only. No new Supabase table, Realtime channel, Storage bucket, location permission, microphone permission, or camera permission is needed for the shell.

## Existing constraints discovered

- Both the top quick-actions row and fixed bottom bar currently expose the same four tabs. The implementation should avoid duplicating LIVE in multiple navigation bars.
- The current tab handler already provides a simple extension point; no routing framework is needed.
- The existing five-language dictionary and `applyLanguage()` mechanism should be reused rather than introducing a separate translation system.
- The app has several existing overlays and feature screens; the LIVE hub should remain inside the authenticated home shell and must not interfere with chat, call, Community, settings, or ICHU MEET visibility.

## Recommended first code change (not yet performed)

Implement only the authenticated LIVE hub shell: localized navigation label, empty-state-first LIVE view, section tabs/cards for For You / World / Rooms / Events, and a clear “demo / not connected yet” label where static examples are used. Keep Nearby, Find People, live media, and all backend integration disabled until their privacy, RLS, cost, and device-test gates are met.
