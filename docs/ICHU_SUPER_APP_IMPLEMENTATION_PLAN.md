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

The initial schema inspection found these existing tables: `profiles`, `chats`, `chat_members`, `messages`, `message_reactions`, `message_receipts`, `statuses`, `status_views`, `push_subscriptions`, `message_push_deliveries`, `call_history`, `call_signals`, `community_settings`, `community_join_requests`, `community_member_preferences`, `community_reports`, `community_moderators`, and `poll_votes`. A later catalog query also found `test_ichu`; all 19 public tables reported RLS enabled.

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

## Security audit — 2026-12-18 (read-only; no database changes)

A direct read of `pg_policies` identified ten policies with tautological self-comparisons. These predicates compare a table alias to itself instead of correlating it to the row being protected, so the moderator/member check can become broader than intended:

- `chat_members`: `Community admins add approved join requests` (moderator check), `Community members join open communities` (settings check).
- `community_join_requests`: `Owners review join requests` (USING and WITH CHECK), `Users request community membership` (settings check), `Users view own join requests or owners review` (moderator check).
- `community_moderators`: `Read community moderators` (member check).
- `community_reports`: `Community admins update reports` (USING and WITH CHECK), `Members report community content` (member check), `Reporter and community admins view reports` (moderator check).
- `messages`: `Community owner moderates messages` (moderator check).

The intended correlation must be to the outer row's `chat_id` (for example, `cm.chat_id = community_reports.chat_id`, `s.chat_id = chat_members.chat_id`, and `cm.chat_id = messages.chat_id`). These are candidate corrections only; policy replacement must wait until the complete access model, existing data, and app query flows have been reviewed. Do not run a blanket string replacement.

Supabase Security Advisor also reports:
- `message_push_deliveries` and `test_ichu` have RLS enabled but no policies. The current grants inspection showed no SELECT/INSERT/UPDATE/DELETE grants for `anon` or `authenticated` on these tables, so do not add client policies just to silence the advisor. Confirm whether `test_ichu` is still needed and verify the intended server-side access path for delivery records.
- Auth leaked-password protection is disabled. This is an Auth security setting, not a SQL policy; review compatibility and explicitly approve before changing it.

All 19 public tables report RLS enabled. This is not proof that every policy is safe. No policies, grants, schema, Auth settings, secrets, Edge Functions, or production code were changed during this audit.

### Required remediation and verification before feature tables
1. Map each affected policy to its owning community row and actual owner/member/moderator roles.
2. Review the full policies, constraints, indexes, triggers, and client query paths; check for overlapping permissive policies that could still grant access.
3. Prepare a reviewed, versioned migration in a proper Supabase migration workflow; do not apply ad-hoc policy DDL directly to production.
4. Test with at least two communities and separate owner, moderator, member, and non-member accounts. Confirm a moderator in Community A cannot read or change Community B's requests, reports, messages, or membership.
5. Re-run targeted SQL checks and Supabase security advisors. Only then begin ICHU FIND/HELP data design.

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
- Latest read-only RLS review found the policy issues documented above; remediation has not yet been applied.


### Additional authorization findings — 2026-12-18

The app's current moderation action updates only `moderation_status`, `moderation_reason`, `moderated_at`, `moderated_by`, and `moderation_source`, filtered by both message ID and active chat ID. The database trigger `set_community_message_moderation()` also checks moderator/owner authority against the message's actual `old.chat_id`, and resets edited community content to pending review. This trigger-side check is correctly scoped. However, the separate permissive message UPDATE policy contains the tautological moderator comparison, so a moderator of Community A may still be allowed by RLS to update content in Community B; the trigger then resets that content to pending. The policy must be scoped even though the trigger blocks cross-community moderation-field edits.

The current database grants also expose broad UPDATE/INSERT column privileges on `community_reports` and `messages` to authenticated users. The moderation trigger protects moderation columns on messages, but there is no equivalent report trigger in the inspected trigger list. Before applying the RLS candidate, add a separate field-level review:
- Reporters should not be able to create a report already marked reviewed/actioned or assign `reviewed_by` / `reviewed_at`.
- Community moderators should only update the review fields and status on reports, not rewrite reporter, category, details or target IDs.
- Join-request reviewers should only update approved review fields/status, not rewrite the requesting user or target community.
- Review whether `community_reports` read access should include reporter details and report content for every member/moderator; preserve privacy and limit access to the intended reporter and same-community owner/moderator.

The candidate SQL at `docs/sql/20261218_community_rls_scope_candidate.sql` only corrects community-row scoping. It is explicitly a review artifact with a final ROLLBACK, not a deployable migration. It must not be applied until the field-level controls and two-community role tests are complete.

The app currently uses one global community record (lookup by `chat_type='community'`) and moderation UI calls the message update with both `id` and `chat_id`. That is useful context, but it does not replace server-side RLS or prove the future multi-community model is secure.


### Field-level authorization design — 2026-12-18

A follow-up read-only review confirmed that the current browser `app.js` does not query or write `community_reports` or `community_join_requests`. The current global community path is open-join: it inserts the signed-in user into `chat_members`; the existing moderation UI only updates message moderation fields. The request/report tables therefore must not be treated as an already-integrated client feature.

The live schema has the expected immutable identity/target fields plus review metadata and status constraints. The live column-privilege catalog shows `authenticated` has SELECT, INSERT and UPDATE on every column of both tables. Correctly scoped RLS alone would not prevent callers from rewriting those columns. No `anon` SELECT/INSERT/UPDATE/DELETE entries were observed in the inspected privilege view.

Added `docs/security/COMMUNITY_FIELD_LEVEL_REMEDIATION.md` as a design-only rollout:
- Verify there are no Edge Function or external consumers before considering temporary direct-client grant revocation.
- Restore only narrow column grants when the feature is implemented.
- Enforce caller identity, reviewer identity, immutable fields and valid state transitions in the database.
- Preserve reporter privacy and prevent cross-community target mismatches.
- Test direct Data API attempts with separate accounts in two isolated communities.

No live SQL/grants/policies/triggers/schema/data/Auth/secrets changed. No report or join-request UI was added. The design is not a migration and does not make PR #3 merge-ready.
