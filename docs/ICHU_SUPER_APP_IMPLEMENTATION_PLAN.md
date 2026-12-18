# ICHU CHAT Digital Super App — implementation sequence

Status: approved product scope; implementation in progress on `development/super-app-foundation`.
Production `main` and the live Supabase schema are not changed by this document.

## Non-negotiable delivery rules

- Preserve private chats, groups, status, voice messages, calls, notifications, login and existing community flows.
- Ship one tested vertical slice at a time. A visible control must perform its real action; no placeholder buttons.
- Every feature has a first-use guide in the selected language, permission rationale, cost/data note, privacy warning and a Help entry.
- Server-side authorization and row-level security are required for user-generated records. Never trust client-supplied owner IDs or moderator flags.
- Ask permission only when needed. Location sharing is explicit, time-limited and revocable. Emergency features must not imply guaranteed emergency-service dispatch.
- No production deployment until CI and manual Android/mobile browser regression checks pass.
- Do not change `clever-task`, secrets, Auth providers or paid-service settings without a separate explicit approval.
- External providers may impose costs or availability limits. SMS, AI, TURN/video and storage are not advertised as unconditionally free.

## Existing capabilities to reuse

The initial schema inspection found these existing tables (all reported with RLS enabled): `profiles`, `chats`, `chat_members`, `messages`, `message_reactions`, `message_receipts`, `statuses`, `status_views`, `push_subscriptions`, `message_push_deliveries`, `call_history`, `call_signals`, `community_settings`, `community_join_requests`, `community_member_preferences`, `community_reports`, `community_moderators`, and `poll_votes`.

Existing code already renders poll messages and reads `poll_votes`; community moderation and audience/location preferences are also present. Reuse these after policy and behavior audits rather than duplicating tables.

## Delivery phases

### Phase 0 — onboarding and safety foundation
- First-use guides and Help centre for existing and new features.
- Language coverage: Malayalam, English, Arabic, Hindi and Urdu.
- Validate guides for Chats, Groups, Status, Calls, Community, ICHU MEET, Profile, Settings, Polls and Attachments.
- Add keyboard/accessibility, mobile viewport and offline cache checks.

Acceptance: every mapped entry point opens the correct guide once per account/device; acknowledgement continues the original action exactly once; Help can reopen every guide; no navigation is swallowed.

### Phase 1 — community utility
1. ICHU FIND: lost/found listings, category, area (optional), safe contact relay, expiry, report and moderation.
2. ICHU HELP: requests/offers, status lifecycle, optional approximate area, report/block and moderator tools.
3. ICHU NOTICE: verified community notices with author, audience, expiry and report workflow.
4. ICHU ALERT: official-source links and clearly labelled community alerts; no unverified emergency claims.

Acceptance: create/read/update/close flows, expiry, server authorization, moderation, report/block and multilingual empty/error states. Do not expose exact location or phone number by default.

### Phase 2 — participation and events
1. ICHU EVENTS: create event, share invite, RSVP, capacity and cancellation.
2. ICHU VOTE: build on existing poll message and `poll_votes` behavior; audit duplicate-vote constraints and result visibility.
3. ICHU TOKEN: queue creation, ticket issue, serving/cancel states and abuse limits.

Acceptance: ownership and role checks, duplicate submission prevention, clear timezone display and reliable state transitions.

### Phase 3 — identity and productivity
1. ICHU CARD: digital profile/business card, QR/deep link, preview before sharing, privacy controls.
2. ICHU SCAN: camera/document import, crop, OCR/PDF only after a safe local-first implementation is selected.
3. ICHU VOICE TEXT and ICHU TRANSLATE: browser/device capability detection and honest fallback when offline or unsupported.
4. ICHU LEARN: language/peer learning rooms with report/block controls.

Acceptance: user-controlled visibility, no public exposure by default, accessible fallback and data minimization.

### Phase 4 — mobility and advanced services
1. ICHU TRACK: opt-in live location sharing with selected recipients, short expiry, visible active indicator and instant stop.
2. ICHU RIDE: ride/carpool offers with safety/reporting and no public precise home addresses.
3. ICHU DONATE: only with verified recipients, transparent fee disclosure and payment-provider review.
4. ICHU MARKET: listings, moderation, scam reporting and clear transaction disclaimers.
5. ICHU VAULT: encrypted/local-first design review before any sensitive document storage.
6. ICHU AI: usage caps, privacy disclosure and cost controls before enabling external inference.

### Separate provider-dependent workstreams
- ICHU MEET: current Jitsi trial is not a guaranteed permanent free service; evaluate hosting, TURN costs and scaling.
- ICHU SMS BROADCAST: wait for provider confirmation on inbound long code, webhook, outbound pricing and Indian DLT/template compliance; enforce JOIN/STOP and delivery reporting.
- Offline nearby chat: evaluate Bluetooth/Wi-Fi Direct limitations and Android/PWA support; do not promise remote internet-free messaging.

## Security gates before any database migration

- Inspect current policies, grants, constraints, indexes and triggers for the relevant tables.
- Define ownership, membership, moderator and recipient access explicitly.
- Add constraints for state transitions, expiry and duplicate actions.
- Confirm new public-schema tables are both RLS-enabled and correctly granted to the Data API roles.
- Test anonymous, authenticated non-owner, owner, member and moderator cases.
- Verify no service-role key or privileged secret reaches browser code.
- Run Supabase advisors and targeted SQL checks after each migration.

## Current implementation checkpoint

- Branch: `development/super-app-foundation`
- Draft PR #3: first-use guide and Help centre.
- Automated checks currently include JavaScript syntax and the repository's existing localization/duplicate-ID checker.
- Browser/device testing and review of RLS policy definitions remain required before merge.
