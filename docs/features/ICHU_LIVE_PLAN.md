# ICHU LIVE — Product and Implementation Plan (Draft)

**Status:** Planning only. This document does not implement or enable ICHU LIVE.
**Target repository:** `ichunetckd/ichu-chat`
**Isolation:** `feature/ichu-live-foundation`; do not merge to `main` until reviewed and tested.
**Cost rule:** Free-first. Do not create paid Supabase branches/projects, start trials, or enable billable services. Confirm any unavoidable third-party cost before use.

## Product vision

ICHU LIVE is a distinct destination inside ICHU CHAT for discovering public conversations, people, and events across countries and languages. It must complement—not replace—private chats, groups, status, calls, Community, or ICHU MEET.

## Proposed navigation and home

- Add one clearly labelled **LIVE** destination in the existing bottom navigation only if the current navigation layout can accommodate it without duplicate icons or crowding.
- LIVE opens a dedicated hub with four simple sections: **For You**, **World**, **Rooms**, and **Events**.
- Use the existing ICHU CHAT visual language and responsive mobile layout. Avoid adding a second persistent icon row.
- Provide empty, loading, offline, permission-denied, and error states; never show fake people, rooms, viewer counts, or events.

## Feature scope

### 1. World discussions
- Public topic feeds with country and language filters; worldwide browsing remains available.
- Clearly distinguish public posts from private messages.
- Report, block, mute, and moderator review paths before public posting is enabled.

### 2. Nearby discovery
- Entirely optional and off by default.
- Ask for location only after the user chooses Nearby; explain why it is needed.
- Prefer coarse area/city matching. Never expose exact coordinates or a user's live location to other members.
- Offer manual country/region selection when permission is denied.

### 3. Live voice rooms
- Room directory, room title/topic, host/moderator roles, participant list, mute controls, raise hand, leave, and report.
- Start with small-room peer-to-peer WebRTC feasibility. Do not promise large-room scale until a free, reliable media relay/SFU option is verified.
- Explain microphone permission and room visibility before joining.

### 4. Live video
- Separate, explicit camera permission and preview.
- Ship only after voice-room reliability, abuse controls, and bandwidth behavior are validated.
- No automatic camera activation.

### 5. Events
- Public event cards with title, description, language, country/region, start time with viewer-local display, host, and RSVP.
- Event creation/editing/deletion permissions and reporting must be enforced server-side.

### 6. Find people
- Search/filter by chosen country, language, and interests.
- Do not reveal phone numbers, email addresses, exact location, or online presence without the user's existing privacy permission.
- Discovery must not automatically create a chat or add a contact.

### 7. Safety and moderation
- Report/block/mute controls, rate limits, spam controls, moderator audit trail, and clear community rules.
- AI moderation is assistive only; provide human review/appeal for consequential actions.
- Do not claim automatic detection is perfect. Do not store or transmit private chat content for public-feed moderation.

## Technical and security guardrails

- Preserve all existing working ICHU CHAT features and production data.
- No changes to `clever-task`, existing call flows, Auth settings, secrets, or production Supabase schema as part of this planning phase.
- Reuse the existing Supabase project only after schema, RLS, Storage, and role boundaries are reviewed. No new paid project/branch.
- Every public table needs explicit row-level access rules and field-level write restrictions. Test with: owner, another authorized member, unrelated authenticated user, anonymous user, and moderator.
- Treat client-side visibility as presentation only; all authorization must be enforced server-side.
- Keep private chats and existing Community data isolated from ICHU LIVE.
- Do not publish user location or start microphone/camera capture without a clear user action and permission.
- Add data minimization, retention/deletion rules, report handling, and abuse-response procedures before launch.
- Realtime and media usage can create costs or quota pressure. Measure limits and disclose costs before enabling any service that is not demonstrably free.

## Delivery phases and release gates

1. **Foundation and UI prototype:** navigation entry, LIVE hub, responsive layout, localization (Malayalam, English, Arabic, Hindi, Urdu), accessible loading/empty/error states. Use mock data only in the prototype and label it clearly.
2. **World feed design and security:** finalize data contract, moderation workflow, RLS/field-level authorization, and isolated API tests before any real public feed is enabled.
3. **Nearby and people discovery:** manual country/language filters first; optional coarse location only after privacy review.
4. **Voice rooms proof of concept:** test two-device WebRTC, reconnect, mute/leave, permissions, and bandwidth. Stop if a dependable free path is unavailable.
5. **Events and video:** implement only after the earlier phases pass their release gates.
6. **Launch review:** Android Chrome/PWA regression, all five locales, accessibility, security tests, performance, and cost/quota review.

## Definition of done

A phase is not complete because code exists or CI passes. It must pass its stated functional, privacy, security, device, and cost checks. No feature is described as live until end-to-end behavior is verified on the deployed app.

## Immediate next task

Create a read-only UI integration map for the current `index.html`, `app.js`, and `style.css`; identify the safest place for a single LIVE navigation entry and its view container. Do not edit production files or Supabase during this task.
