# ICHU LIVE — World Feed UI/API Integration Blueprint

**Status:** Implementation blueprint only. No feed API or database connection is implemented by this document.
**Date:** 2026-12-22
**Branch:** `feature/ichu-live-foundation`

## 1. Scope and non-goals

This blueprint covers only the first ICHU LIVE release: an authenticated, text-only World Feed with country/language filters, create/delete-own-post, reactions, report, block, and mute.

Not included in this phase: Nearby/location, people search, direct messaging, voice/video rooms, events, AI enforcement, realtime subscriptions, media uploads, or anonymous feed access.

The current LIVE screen is a preview hub. Existing labels/tiles marked Coming Soon must remain clearly non-functional until each feature is separately implemented and tested. Never populate the real feed with invented users, posts, counts, or activity.

## 2. Layer boundaries

1. **UI layer** — renders loading, empty, content, offline, and error states; performs client-side convenience validation only.
2. **Session layer** — obtains the current Supabase Auth session and refreshes expired tokens using the existing supported client flow.
3. **LIVE data adapter** — the only browser module allowed to call approved LIVE endpoints; normalizes responses and maps stable error codes to localized message keys.
4. **Trusted API layer** — verifies JWT, derives actor identity, validates payloads, applies rate limits, and enforces authorization.
5. **Database layer** — constraints, RLS, least-privilege grants, immutable/protected fields, and indexes.
6. **Audit/moderation layer** — server-side report review and moderation decisions with durable audit evidence.

The browser must never contain a service-role key, moderator secret, or trusted role assignment. UI visibility is not authorization.

## 3. UI-to-operation mapping

| UI action | Data adapter operation | Required server invariant |
|---|---|---|
| Open World feed | `listPublishedPosts(cursor, filters)` | Authenticated user; published-only; bounded page; block/mute filtering before pagination |
| Load next page | `listPublishedPosts(nextCursor, filters)` | Stable cursor; no duplicate/omitted eligible posts under documented semantics |
| Create post | `createPost(body, language, country)` | Author derived from JWT; body bounds; rate limit; server-controlled status/visibility |
| Delete own post | `deleteOwnPost(postId)` | Author-only; no client ability to delete another user's post |
| React/unreact | `setReaction(postId, reaction|null)` | Actor derived from JWT; one current reaction per user/post; idempotent |
| Report post | `submitReport(postId, reason, explanation?)` | Reporter derived from JWT; allow-listed reason; private receipt; no automatic punishment |
| Block/unblock | `setBlock(targetId, enabled)` | Own private relationship only; idempotent; no target notification |
| Mute/unmute | `setMute(targetId, enabled)` | Own private relationship only; idempotent; feed-only effect |
| View safety settings | `getMySafetySettings()` | Returns only caller's own block/mute settings |
| Appeal decision | Not exposed in ordinary-user UI | Reviewer-only trusted operation; appealant sees only safe status |

These are adapter method names, not deployed endpoints or existing functions.

## 4. Data adapter contract

Use one isolated module (proposed path: `src/ichu-live/world-feed-api.js`; confirm repository conventions before creating it). It should expose typed/validated operations and must not be called directly from arbitrary UI handlers.

Expected normalized success shape:
- `ok: true`
- `data`: validated public-safe fields only
- `requestId`: correlation identifier when supplied by server

Expected normalized failure shape:
- `ok: false`
- `code`: stable machine-readable code
- `messageKey`: key from the five-language safety/UI dictionaries
- `requestId`: safe correlation identifier when supplied

Never pass raw SQL errors, stack traces, report contents, moderator notes, or other users' private safety settings into the UI.

### Post response allow-list

The feed UI may receive only:
- post ID
- public display name/avatar only if existing profile privacy rules explicitly allow it
- body text (rendered as text, never injected as HTML)
- selected language/country filters where the user chose to publish them
- created timestamp
- safe aggregate reaction counts and the current viewer's own reaction state
- current viewer's own author-control capability, derived server-side

Do not return email, phone, exact coordinates, internal moderation notes, reporter identity, hidden status details, or private block/mute relationships.

## 5. State machine and interaction rules

### Feed screen
- `idle` → `loading` → `ready` or `empty`.
- `loading_more` retains already loaded posts and shows a local loading indicator.
- `offline` preserves already loaded public-safe content but does not claim new writes succeeded.
- `error` shows a localized retry action and does not fabricate an empty feed.
- A filter change resets cursor and loads a fresh first page.
- Ignore stale responses from earlier filter/session requests so they cannot overwrite newer results.

### Create post
- Disable duplicate submission while a request is in flight.
- Keep draft text locally if the network fails; do not show the post as published until the server confirms.
- If the request times out, mark status as unconfirmed and reconcile by safe retry/idempotency key before showing success.
- Clear the draft only after confirmed success.

### Delete
- Confirm the destructive action with an accessible localized dialog.
- Remove the post from the current view only after server confirmation, or mark it pending with a clear rollback if the operation fails.
- Never expose an admin delete control to ordinary users.

### Block and mute
- Show distinct confirmation copy explaining the different effects.
- Update the current feed only after the server confirms.
- Do not reveal the action to the target or imply a global takedown.
- Keep settings private to the current account.

### Report
- Report dialog includes a fixed reason list and optional bounded explanation.
- Explain that reporting sends a case for review and does not guarantee removal.
- After confirmed submission, show a private receipt; do not expose report status details beyond safe receipt.

## 6. Accessibility and localization

- All user-facing labels, errors, validation messages, dialogs, and empty states use translation keys in Malayalam, English, Arabic, Hindi, and Urdu.
- Arabic/Urdu layouts must set correct RTL direction while preserving readable mixed-direction usernames, IDs, and timestamps.
- Controls have accessible names, visible focus, keyboard operation, and touch targets suitable for mobile.
- Do not rely on color alone for report/block/mute state.
- Preserve text entered by the user across language changes and transient failures.
- Do not concatenate translated fragments to form sentences; use complete localized messages.

## 7. Performance and reliability

- Use bounded cursor pagination; do not fetch the entire feed.
- Debounce filter changes and cancel/ignore stale requests.
- Do not poll rapidly or subscribe to realtime in v1.
- Cache only public-safe feed pages, scoped by account and filter; never cache reports, appeal records, private safety settings, or moderation data in a shared cache.
- Clear account-scoped cached data on sign-out/account switch.
- Respect server rate limits and retry only safe/idempotent operations with bounded backoff.
- Do not retry non-idempotent writes blindly without an idempotency key or reconciliation path.

## 8. Required frontend/API integration tests

- Session missing/expired: protected calls fail safely; no optimistic success.
- A and B accounts: A cannot see B's private safety settings, reports, or appeals.
- Block/mute: filtered before cursor/page calculation; counts and next cursor do not leak filtered posts.
- Hidden/removed posts: no body or metadata leak via feed, search, count, cursor, or cache.
- Forged author/reporter/appellant IDs: server ignores/rejects them.
- Create/report/block/mute repeated quickly: no duplicate records or inconsistent UI.
- Slow response, offline transition, timeout-after-commit, and 5xx: correct unconfirmed/error/retry behavior.
- Sign-out/account switch: clear private client state and prevent prior account data flashing.
- All five locales: copy parity, RTL/LTR layout, long text, and accessibility labels.
- Existing chat tabs, bottom navigation, login, private messages, calls, and Community remain unchanged.

## 9. Implementation sequence

1. Confirm the exact current DOM IDs, navigation handlers, translation mechanism, and module/bundler conventions in the branch.
2. Build a UI-only state adapter with clearly labelled local mock fixtures for development; never mix mock data with production sessions.
3. Add unit tests for state transitions, error mapping, stale-response handling, and account-switch cleanup.
4. Implement API only after schema/RLS/grants are tested in an isolated Supabase database.
5. Connect the adapter to the isolated API and run the backend test matrix.
6. Conduct Android Chrome/PWA and five-language accessibility/regression review.
7. Keep the LIVE entry preview-only until every gate passes; request explicit production approval before any deployment.

## 10. Explicit non-actions

- No browser API adapter, API endpoint, database table, migration, RLS policy, or production connection is created by this document.
- No mock content may be represented to users as real community activity.
- No changes to existing private-chat flows, Auth behavior, push/call paths, or Storage policies.
- No Supabase project/branch is created and no production deployment is authorized.
- The `clever-task` Edge Function remains untouched.
