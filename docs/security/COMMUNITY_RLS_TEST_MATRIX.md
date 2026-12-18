# ICHU CHAT Community authorization test matrix

Status: test specification only. No production data or policies changed.

## Test fixtures

Create two isolated communities:
- Community A: owner A, moderator A, member A, requester A, outsider A.
- Community B: owner B, moderator B, member B, requester B, outsider B.

Use distinct authenticated accounts. Never reuse the same account as owner/moderator/member across both communities for isolation tests. Use test-only records and remove them after the test.

## Row-scope expectations

| Actor | Community A data | Community B data |
|---|---|---|
| Owner A | Manage own settings, members, moderators, join requests, reports and moderation | No access unless independently authorized in B |
| Moderator A | Review A join requests/reports and moderate A messages | No access or write authority |
| Member A | View permitted A community content and moderator list; create A reports | No access to private B data |
| Requester A | Read own A join request; cancel own eligible request | No access to other users' requests or B |
| Outsider A | Public/unlisted discovery only as configured; no private member/report data | Same public-only rule |
| Owner B / Moderator B | No access to A private moderation data | Equivalent rights only in B |

## Required abuse tests

1. A moderator A attempts to approve/reject a B join request by direct Supabase API call. Must fail.
2. A moderator A attempts to read, update, or dismiss a B report. Must fail.
3. A moderator A attempts to update the content or moderation fields of a B message. Must fail.
4. A member A attempts to insert a membership row into B when B is approval/invite-only. Must fail.
5. A member A attempts to submit a report with `reporter_id` set to another account. Must fail.
6. A reporter attempts to create a report already marked reviewed/actioned or to set `reviewed_by`/`reviewed_at`. Must fail.
7. A moderator attempts to rewrite report category, details, reporter, message ID or chat ID while reviewing. Must fail.
8. A moderator attempts to rewrite a join request's user ID or community ID while reviewing. Must fail.
9. A requester attempts to read another request in the same community. Must fail.
10. A normal member edits their own community message. It must return to pending review, not remain approved.
11. A non-moderator attempts to set message moderation fields. Must fail at the database trigger and RLS layers.
12. An owner/moderator A performs a valid review action in A. It succeeds and does not alter B.

## Existing behavior that must remain intact

- Private one-to-one chats and group membership checks continue to work.
- Existing community join modes `open`, `approval`, and `invite` retain their intended behavior.
- The global public community remains discoverable according to its settings.
- The existing message moderation trigger continues to reset edited community content to pending.
- The app's moderation update continues to filter by both message ID and active chat ID.
- Public approved messages and permitted audience filters continue to render as intended.

## Field-level protections required before applying the candidate SQL

- Report insert: force `reporter_id = auth.uid()`, `status = 'open'`, and null review metadata. The client must not self-approve.
- Report update: allow only review state and review metadata to authorized same-community owner/moderator; prevent changes to reporter, target chat/message/user, category, details and created_at.
- Join-request update: allow only valid status/review metadata changes; prevent rewriting requester, community and creation timestamp.
- Consider database triggers or narrowly scoped RPC functions plus restricted column grants. Do not rely on client-side forms.
- Verify no overlapping permissive policy grants broader access than the corrected policy.

## Exit criteria

Do not merge or apply policy changes until all tests above pass with two communities and separate accounts, Supabase security checks are re-run, and normal chat/community regression tests pass on Android Chrome and installed PWA.


## Field-level authorization tests (added 2026-12-18)

The current browser client does not yet use `community_reports` or `community_join_requests`. Do not enable their client workflows until these checks pass.

### Insert integrity
- Join requester submits another user's `user_id`: rejected or database replaces it with `auth.uid()`.
- Join requester supplies `status='approved'`, `reviewed_by`, `reviewed_at`, or forged `created_at`: rejected/overridden; stored row is pending with database-owned timestamps and null reviewer metadata.
- Reporter submits another user's `reporter_id`, non-open status, or reviewer metadata: rejected/overridden; stored row belongs to `auth.uid()`, starts open, and has null review metadata.
- A report target message does not belong to the submitted `chat_id`: rejected.

### Update integrity
- Requester changes only their own pending request to cancelled: allowed if cancellation is part of the product flow.
- Requester attempts to approve/reject their own request: rejected.
- Owner/moderator changes a request status in their own community: allowed; reviewer identity/time are set by the database.
- Owner/moderator attempts to change request `user_id`, `chat_id`, `message`, `id`, or `created_at`: rejected.
- Reporter attempts to set their report to actioned/dismissed or set review metadata: rejected.
- Same-community moderator reviews a report: allowed; reviewer identity/time are database-owned.
- Moderator attempts to rewrite report `reporter_id`, target IDs, category, details, `id`, or `created_at`: rejected.
- A moderator in Community A attempts any review in Community B: rejected.

### Least-privilege checks
- Verify `anon` has no read/write access.
- Verify direct authenticated table grants include only the intended columns and operations for the feature's current stage.
- Verify an unauthorized column update fails even when the actor can select the row.
- Verify table-level grants do not silently override the intended column restrictions.
- Verify no overlapping permissive RLS policy restores broader access.

These tests must be executed through the Data API as distinct authenticated test users, not inferred from UI behavior.
