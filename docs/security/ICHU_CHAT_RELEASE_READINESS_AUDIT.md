# ICHU CHAT — Release Readiness Audit

Audit date: 2026-12-22
Branch: feature/ichu-live-foundation
Status: **Not release-ready.** This report separates verified checks from blockers and device-only checks.

## Verified in this audit

- GitHub Actions workflow ICHU timezone validation, run 51002716723 (run #55): **success**.
- Application JavaScript syntax: passed in CI.
- ichu-live-state.js syntax: passed in CI.
- ICHU LIVE state-transition tests: passed in CI.
- Offline helper precache and script-order check: passed in CI.
- Full HTML translation-key coverage and duplicate-ID regression check for ml, en, ar, hi, ur: passed in CI.
- ICHU LIVE translation-key checks for ml, en, ar, hi, ur: passed in CI.
- ICHU LIVE safety-copy checks for all five locales: passed in CI.
- Viewer-local timezone formatting check: passed in CI.
- HTML audit: 222 IDs found, no duplicate IDs. Static JS-to-HTML reference scan found nine IDs not present in static HTML; these are guarded/dynamic references and require runtime review, not automatically defects.
- ICHU LIVE schema and RLS plans are documentation/proposals only; no production schema has been changed.

## Production database findings (read-only inspection)

Supabase project vgnxiqsyupcqdojbwrlq was inspected without making database changes.

### Security blockers

1. Several Community RLS policies contain tautological comparisons such as cm.chat_id = cm.chat_id or s.chat_id = s.chat_id where the policy should correlate the subquery row with the target row. These comparisons do not enforce the intended community boundary.
2. Affected policy areas include chat_members (moderator approval and open-community join), community_join_requests (moderator visibility/review), community_moderators (member visibility), community_reports (report insertion and moderator visibility/update), and messages (moderator update authorization).
3. Multiple permissive policy warnings exist for chat_members INSERT and messages UPDATE. PostgreSQL combines permissive policies with OR semantics; fixing only one policy is not sufficient to prove the intended boundary.
4. A read-only information_schema grant audit found TRUNCATE, TRIGGER, and REFERENCES privileges granted to anon on 18 public tables and authenticated on 19 public tables. These broad grants need least-privilege review; RLS does not constrain TRUNCATE. The audit did not attempt destructive operations.
5. Supabase Security Advisor currently reports leaked-password protection disabled.
6. Supabase reports RLS-enabled/no-policy on message_push_deliveries and test_ichu. Do not add broad client policies: message_push_deliveries is server-managed. Investigate the origin and purpose of test_ichu before any change.

### Required safe remediation sequence

- Provision/authorize an isolated Supabase branch or disposable project first; production is not a test environment.
- Rebuild the affected Community policies as a complete set, with explicit target-row correlation and TO authenticated.
- Review grants/ACLs and column-level update permissions alongside RLS; RLS alone does not constrain TRUNCATE or all table privileges.
- Add negative tests with unrelated users and two unrelated communities for SELECT, INSERT, UPDATE, DELETE, moderator operations, report privacy, and membership changes.
- Run Supabase Security Advisor after the isolated migration.
- Review auth leaked-password setting and decide whether to enable it with a user-impact assessment.
- Only after all tests pass, prepare a production migration and obtain explicit approval before applying it.

## Not verified — do not claim working yet

- Real Android camera/microphone permissions and call audio in foreground/background.
- Incoming call/ringtone behavior and FCM delivery while the app is closed.
- Native Android share sheet registration and single-tap sharing.
- Actual gallery/camera picker behavior on supported devices.
- End-to-end login, private chat, groups, status upload/viewing, read receipts, reactions, and push notifications on two real accounts.
- ICHU LIVE backend feed, moderation pipeline, report/block/mute/appeal execution. Current feed remains a preview with no connected production feed.

## Release gate

Do not merge PR #7 or deploy this branch until:
1. Community RLS/ACL blockers are remediated and negatively tested in isolation.
2. Core chat/call/share flows pass two-account and Android-device tests.
3. No dummy or disabled controls are presented as working features.
4. CI is green on the final commit.
5. Production changes have a reviewed migration and explicit approval.

## Change safety

This audit did not change production database objects, policies, grants, Auth settings, secrets, Storage, Edge Functions, or user data. The clever-task Edge Function was not touched. The PR remains a draft and production remains unchanged.
