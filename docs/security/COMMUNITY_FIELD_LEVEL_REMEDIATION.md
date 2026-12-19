# Community report and join-request field-level security design

Status: design/review artifact only. **Not a migration. Nothing in the live Supabase project was changed.**

## 1. What the current app actually uses

A source review of `app.js` on `development/super-app-foundation` found:

- The browser app does not currently query or write `community_reports` or `community_join_requests`.
- Current ICHU COMMUNITY joining is the open-membership path: `publicChat()` inserts the current user into `chat_members`; `getCommunityChat()` creates the global community with `join_mode = 'open'`.
- The existing moderation UI only approves/rejects messages by updating `messages`, filtered by both message ID and active chat ID.
- Therefore, do not add report or approval-request UI that assumes these tables are already safely integrated. First complete the database authorization work and then implement the client workflow against the verified contract.

This is a source inspection, not proof that no external/server-side consumer exists. Check Edge Functions, scheduled jobs and any external integrations before changing grants.

## 2. Live schema and grants observed (read-only)

### `community_join_requests`

Columns: `id`, `chat_id`, `user_id`, `message`, `status`, `created_at`, `reviewed_at`, `reviewed_by`.

Constraints include a unique `(chat_id, user_id)`, foreign keys to chats/users, and status values `pending`, `approved`, `rejected`, `cancelled`.

### `community_reports`

Columns: `id`, `chat_id`, `message_id`, `reported_user_id`, `reporter_id`, `category`, `details`, `status`, `created_at`, `reviewed_at`, `reviewed_by`.

Constraints include categories `spam`, `harassment`, `hate`, `sexual`, `violence`, `scam`, `illegal`, `other`; statuses `open`, `reviewing`, `actioned`, `dismissed`.

### Data API privileges

The live privilege catalog currently shows the `authenticated` role has SELECT, INSERT and UPDATE on every column of both tables. The `anon` role has REFERENCES entries only in the inspected column-privilege view; no anon SELECT/INSERT/UPDATE/DELETE entries were observed.

RLS is enabled, but the policies previously documented still contain tautological self-comparisons. Row policies do not restrict which columns a caller may write. This combination means column-level safeguards are required in addition to correctly scoped RLS.

## 3. Recommended safe rollout

### Stage A — keep these tables out of the browser until ready

Before adding client features, verify there are no Edge Function, scheduled or external consumers. If none exist, prepare a separate, reviewed least-privilege migration to temporarily revoke direct `authenticated` SELECT/INSERT/UPDATE on these two tables while keeping RLS enabled. This is a proposal only; do not apply it as part of this document. It prevents a half-built UI from relying on unsafe direct writes. Service-role server access is separate, but any server path must independently validate the authenticated caller and community membership.

### Stage B — restore only the required column privileges

When the feature is ready, use column grants rather than table-wide writes:

- Join-request creation: allow only the user-supplied target community and optional message. The database must derive `user_id` from `auth.uid()`, force `status = 'pending'`, and own `id`/`created_at`/review metadata.
- Join-request review: allow only the review status/metadata columns. Never permit a reviewer to rewrite `chat_id`, `user_id`, `message`, `id` or `created_at`.
- Report creation: allow only target community/message/user, category and details. The database must derive `reporter_id` from `auth.uid()`, force `status = 'open'`, and own `id`, `created_at`, `reviewed_at`, and `reviewed_by`.
- Report review: allow only `status`, `reviewed_at`, and `reviewed_by`. Never permit a reviewer to rewrite the reporter, target IDs, category, details or creation time.

Column grants are not enough by themselves: a BEFORE trigger (or a narrowly designed, reviewed database operation) must enforce actor-specific state transitions. For example, a requester may cancel their own pending request, while only the owner/moderator of that same community may approve/reject it. A reporter must never self-approve a report. The database, not the client, sets reviewer identity and timestamp.

### Stage C — row authorization and privacy

- Correlate every membership/moderator lookup to the protected row's actual `chat_id`; do not use self-comparisons such as `cm.chat_id = cm.chat_id`.
- Requesters may read only their own request; same-community owners/moderators may read requests they are authorized to review.
- Reporters may read their own reports. Only the owner/moderator of that report's community may review it. Do not expose all reporter identities/details to ordinary community members.
- Prevent cross-community message/report/request references: validate that the target message and reported user are actually associated with the supplied community as appropriate.
- Avoid SECURITY DEFINER as a shortcut. Prefer invoker-context operations and RLS. If a privileged function is genuinely unavoidable, isolate it from exposed schemas, validate `auth.uid()` and the exact community inside it, pin `search_path`, and grant EXECUTE narrowly.

## 4. Required tests before enabling the client workflow

Extend `COMMUNITY_RLS_TEST_MATRIX.md` to cover:

1. Direct inserts attempting to spoof `user_id` / `reporter_id`, pre-approve, or set review metadata.
2. Direct updates attempting to rewrite immutable identifiers, message details, category, or creation timestamps.
3. Requester cancellation versus moderator approval/rejection state transitions.
4. Reporter self-review attempts and moderator review from a different community.
5. Report visibility: reporter, same-community owner/moderator, ordinary member, and outsider.
6. Cross-community message and reported-user mismatch.
7. Existing global open-join and normal chat behavior remains unchanged.

Use separate test accounts and two isolated communities. Run direct Data API calls as each role, not only UI clicks. Re-run policy/grant inspection and Supabase advisors after the migration.

## 5. Explicit non-actions

- No production SQL, grants, policies, triggers, schema, data, Auth settings or secrets changed.
- No Edge Function, including `clever-task`, changed.
- No client report/join-request UI was added.
- This design does not authorize merging PR #3 or deploying to `main`.


## 6. Additional trigger and live-row checks (read-only, 2026-12-18)

- The live database currently has zero rows in `community_reports`, `community_join_requests`, and `community_moderators`; it has one `chat_type='community'` chat. This reduces existing-row migration risk but does not prove there are no external consumers.
- Trigger inspection found no table triggers on `community_reports` or `community_join_requests`. The existing `messages` table has a moderation guard trigger and a reply-validation trigger, plus a separate push-notification trigger.
- The moderation guard resets community message inserts and content edits to pending review. For moderation-only updates it checks chat creator or a moderator row scoped to the message's old chat ID. This is useful defense-in-depth, but it does not replace the too-broad RLS policy already documented.
- Because no moderator rows currently exist, the cross-community moderator test requires controlled test fixtures in a staging project; current production data cannot demonstrate the boundary.

Do not infer that the empty report/request tables can safely be repurposed or that new client UI is safe. Add database-side validation and run direct Data API tests before first use.
