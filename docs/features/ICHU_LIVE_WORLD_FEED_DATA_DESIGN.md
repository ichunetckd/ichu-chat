# ICHU LIVE — World Feed Data and Authorization Design

**Status:** Design proposal only — not a migration and not connected to production.
**Date:** 2026-12-22
**Branch:** `feature/ichu-live-foundation`

## Goal and first release boundary

Build a separate public text-post feed for ICHU LIVE. The first functional release should be text-only, authenticated-user posting, public read access according to a clearly chosen product rule, author deletion, report submission, and moderator review. Do not include live audio/video, Nearby, exact location, direct messaging, or broad people search in this first release.

Do not reuse `messages`, `chats`, or Community membership as the LIVE feed's storage or authorization model. The existing Community policy audit is a separate release blocker for Community integration.

## Proposed entities

Names are conceptual. Confirm naming, existing schema collisions, types, and indexes against a disposable database before creating any SQL migration.

### `live_posts`

- `id` UUID primary key.
- `author_id` UUID, references `auth.users(id)`, not nullable.
- `body` text, not nullable; enforce a conservative maximum length (for example 2,000 characters) in both UI and database.
- `language_code` text, optional, validated against an allowed short-code set.
- `country_code` text, optional ISO 3166-1 alpha-2; used only as a user-selected feed filter, not inferred location.
- `visibility` text with a narrow allow-list; first release supports only `public`.
- `status` text with a narrow allow-list such as `published`, `hidden`, `removed`; only trusted moderation code can change moderation state.
- `created_at`, `updated_at` timestamps.
- No precise coordinates, phone number, email, or private-chat identifiers.

### `live_post_reactions`

- `post_id` UUID references `live_posts(id)`.
- `user_id` UUID references `auth.users(id)`.
- `reaction` constrained to a small allow-list.
- Unique constraint on (`post_id`, `user_id`) for one current reaction per user.

### `live_post_reports`

- `id` UUID primary key.
- `post_id` UUID references `live_posts(id)`.
- `reporter_id` UUID references `auth.users(id)`.
- `reason_code` constrained to a fixed list; optional bounded explanation.
- `status` controlled by moderation, e.g. `open`, `reviewing`, `resolved`, `dismissed`.
- `created_at`, `reviewed_at`, `reviewer_id` as appropriate.
- Unique/abuse controls should prevent repeated duplicate reports without blocking legitimate separate reports.

### `live_moderators`

- `user_id` UUID references `auth.users(id)`.
- `scope` constrained to platform-level roles only for this first public feed (no self-service assignment).
- `appointed_by`, `created_at`.
- No client INSERT/UPDATE/DELETE. Provisioning and revocation must use a trusted administrative process with audit trail.

## Authorization model (policy intent, not executable SQL)

| Entity | Anonymous | Signed-in user | Author | LIVE moderator |
|---|---|---|---|---|
| Published public posts | Read only if product explicitly chooses public anonymous feed | Read | Read own | Read |
| Create post | No | Create as self, published only | — | Same as user |
| Edit post | No | No edit in v1 (delete/repost) | Optional later with immutable author/id/created_at | Moderation workflow only |
| Delete post | No | No | Delete own post | Hide/remove via audited moderation path |
| Reactions | No | Add/remove own reaction | Same | Same |
| Reports | No | Submit as self | Submit as self | Review assigned/authorized reports |
| Moderator roster | No | No public roster by default | No | Only trusted internal access |

A separate product decision is required for anonymous reading. Recommended v1 default: require sign-in for both reading and posting until abuse controls and privacy expectations are validated.

## RLS and database safeguards

1. Enable RLS on every exposed LIVE table.
2. Explicitly grant only the minimum table/column privileges required by the client; RLS does not replace SQL grants.
3. Use `TO authenticated` for signed-in operations and bind ownership to `(select auth.uid())`.
4. Keep authorization checks row-correlated to the target record. Never compare an alias to itself.
5. Audit every policy for each table/action. PostgreSQL permissive policies combine with OR semantics; an extra broad policy can defeat a narrow one.
6. Protect author, timestamps, visibility, status, moderation fields, and report reviewer fields from client updates. Prefer no post-edit in v1 and a narrow trusted moderation RPC/Edge Function with server-side authorization for moderation changes.
7. Use restrictive policies only where a genuinely global constraint is needed and test their interaction with all permissive policies; do not use them as a substitute for understanding the policy matrix.
8. Index feed ordering/filter fields and foreign keys after checking actual query plans. Paginate with a stable cursor (created_at plus id), not unbounded reads.
9. Rate-limit post creation, reactions, and reports server-side; enforce body length and input normalization at the database boundary.
10. Never put a service-role key in browser code. Do not use editable user metadata as an authorization source.
11. Avoid storing precise location. Country and language filters are user-selected preferences; Nearby, if ever added, requires separate opt-in and a privacy review.

## Moderation and abuse workflow

- Report submission records the reporter and target post; it does not automatically punish the author.
- Moderation actions record actor, target, action, reason, timestamp, and prior/new state in an append-only audit log.
- Add block/mute controls before algorithmic recommendation or unrestricted user discovery.
- Use automated detection as a queueing aid, not the sole decision-maker for consequential enforcement. Provide appeal/review.
- Add anti-spam limits and duplicate-content controls before public launch.

## Required tests before implementation

- Unauthenticated session cannot create, react, report, or enumerate private/moderator data.
- User A cannot create a post as User B or alter author/status/visibility/moderation columns.
- User A cannot react to or report a nonexistent/hidden/private target.
- A report must point to an existing LIVE post; reporter identity must equal the authenticated user.
- Ordinary users cannot read report queues, moderator roster, audit log, or moderation notes.
- A non-moderator cannot hide/remove a post or resolve a report.
- A moderator can act only within the explicitly granted LIVE scope.
- One moderator role cannot be self-assigned or escalated through profile metadata.
- Feed pagination is stable under concurrent inserts and never leaks non-published records.
- Realtime subscriptions, if added later, must obey the same authorization and be tested separately.

## Implementation sequence

1. Inspect existing schema, grants, extensions, naming collisions, and migration history in a disposable local/test project.
2. Agree on anonymous-read policy and moderator operating model.
3. Create migration through the Supabase CLI migration workflow; apply only to the disposable test database.
4. Add pgTAP tests and authenticated-session API tests for positive and negative cases.
5. Run Supabase security/performance advisors; inspect query plans and indexes.
6. Build text-only feed UI against the isolated environment; test on two Android devices and all five supported languages.
7. Only after explicit release approval and passing tests, plan a production migration and deploy separately.

## Cost and scope

The text-only feed can use the existing Supabase/GitHub Pages stack initially, subject to current quotas and usage. No third-party live-streaming service is required for this first phase. Audio/video rooms and large-scale media delivery need a separate cost and capacity review.
