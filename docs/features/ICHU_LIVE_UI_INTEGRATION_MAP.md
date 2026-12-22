# ICHU LIVE — Current UI Integration Map

**Status:** Updated after the navigation cleanup and LIVE preview shell work.
**Branch:** `feature/ichu-live-foundation`
**Scope:** Source inspection only; this document does not authorize production deployment.

## Current navigation structure

- The duplicate top `.quick-actions.whatsapp-tabs` navigation has been removed from `index.html`.
- The fixed `#bottomNav.bottom-nav` is the single main navigation and contains Chats, Groups, Status, Calls, and LIVE.
- Each bottom navigation label now has a `data-i18n` key; the existing `applyLanguage()` path also resolves tab labels from the selected language dictionary.
- The delegated click handler in `app.js` finds `[data-tab]`, calls `showTab(name)`, and retains the existing tab-specific loading behavior.
- `showTab()` includes `live` in its allow-list and toggles the `liveTab` view with the other home tabs.
- `style.css` already contains the fixed bottom navigation and mobile sizing rules. Keep any future LIVE-specific styling scoped to the LIVE view.

## Current LIVE preview

- The authenticated home shell contains a dedicated `#liveTab` view.
- The preview presents For You, World, Live Rooms, and Events sections.
- The preview is explicitly labelled as not connected; the sections are not real feeds or live services.
- Five locale dictionaries provide Malayalam, English, Arabic, Hindi, and Urdu copy for the LIVE preview.
- Arabic and Urdu continue to use the existing RTL document direction behavior.
- No real World feed, nearby discovery, people search, voice/video rooms, or events backend is connected.

## Safest next integration points

1. Keep the single bottom navigation; do not restore the removed top duplicate row.
2. Keep `liveTab` as a sibling tab view inside the authenticated home shell; do not nest it inside Chats.
3. Reuse the existing delegated `data-tab` click handling and `showTab()` allow-list. Do not add a second navigation event listener.
4. Reuse the existing language dictionaries and `applyLanguage()`; check all five locales and RTL/LTR behavior after any label change.
5. Scope new CSS to `#liveTab` / `.ichu-live-*`; avoid broad overrides to chat, status, calls, or bottom navigation.
6. Keep backend integration disabled until the data contract, authorization matrix, moderation process, isolated tests, and cost review pass.

## Release and safety constraints

- The current PR is a draft on `feature/ichu-live-foundation`; it is not merged or deployed to production.
- Do not run migrations or alter production Supabase tables, RLS, grants, Auth, Storage, secrets, or Edge Functions during UI work.
- Do not change the `clever-task` Edge Function.
- Do not request location, microphone, or camera permissions from the preview shell.
- Do not show fabricated users, posts, rooms, viewer counts, or events as live data.
- CI success verifies the configured automated checks only; Android Chrome/PWA visual and regression testing across all five locales remains a separate manual release gate.
