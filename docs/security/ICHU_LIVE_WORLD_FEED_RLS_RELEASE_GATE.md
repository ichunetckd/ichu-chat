# ICHU LIVE World Feed — RLS Release Gate

Status: design and review checklist only. No SQL has been executed and no production objects have been changed.

## Release decision

**Do not connect the World Feed UI to the existing Community `messages` table yet.** The prior read-only Community review identified malformed self-comparisons in several existing RLS policies, including policies on `messages`, `chat_members`, `community_reports`, and related Community tables. PostgreSQL permissive policies combine with OR semantics, so correcting one policy in isolation is not sufficient evidence that the table is safe.

The existing Community tables serve private chats and established community workflows. ICHU LIVE is a separate public-discussion product surface. It must not inherit private-chat assumptions or weaken existing chat isolation.

## Recommended isolation boundary

Before implementation, choose and document one of these options:

1. **Dedicated ICHU LIVE tables and policies (preferred):** public posts, post reactions, user blocks/mutes, reports, and moderation decisions use a separate, narrowly scoped schema/table set. Existing private messages remain unchanged.
2. **Shared tables only after a complete policy redesign:** requires a complete inventory of every policy, grant, trigger, function, and Data API exposure for each shared table, followed by regression proof for private chats and Community.

Do not create tables or migrations as part of this checklist.

## Minimum data model requirements

A reviewed proposal should identify, at minimum:

- Post identity, author identity, body/media references, visibility, moderation state, and server-generated timestamps.
- Explicit audience rules. Public-feed visibility must not imply access to private chats, phone numbers, profile secrets, or storage objects.
- Reaction uniqueness per (post, user, reaction type), with authorization checks.
- Report records private to the reporter and authorized moderation roles; reported content must not become public through report joins.
- Block/mute relationships scoped to the requesting user. A block must suppress feed visibility in both directions as product policy specifies, without revealing private relationship details.
- Moderation actions and appeals with distinct permissions and auditable actor identity.
- Pagination based on stable server ordering and opaque cursors; never accept client-supplied author IDs as proof of identity.

## Required RLS and grant review

For every new table and every shared table considered for reuse:

- Inventory all policies for SELECT, INSERT, UPDATE, and DELETE; record policy command, role, permissive/restrictive mode, and expression.
- Review the complete OR-combined policy set, not only the newly added policy.
- Correlate every subquery to the target row explicitly. Reject tautologies such as `alias.id = alias.id`.
- Test both positive and negative cases with at least two unrelated authenticated users, a private-chat member/non-member pair, an anonymous role, and a moderator role.
- Restrict updates to approved columns; prevent clients from changing author, moderation status, visibility, timestamps, or audit fields.
- Remove unnecessary client TRUNCATE, TRIGGER, REFERENCES, and MAINTAIN privileges only after checking feature dependencies and the actual migration role/default privileges.
- Verify schema exposure and function EXECUTE privileges through the configured Data API, not by assuming the runtime schema list.
- Keep moderation and privileged writes on trusted server paths. Never ship service-role or secret keys to browser code.

## Mandatory negative tests

| Test | Expected result |
|---|---|
| Anonymous user reads an unpublished/private post | Denied |
| User A reads User B's private chat message through feed endpoints | Denied |
| User A submits a post with User B as author | Denied; author comes from auth identity |
| User A updates User B's post | Denied |
| User changes own post moderation state or created timestamp | Denied |
| User reads another reporter's report | Denied |
| User invokes moderator-only action | Denied |
| Blocked/muted account appears in feed contrary to policy | Excluded |
| Guessed post ID or cursor exposes non-public content | Denied |
| Duplicate reaction violates uniqueness | Rejected/idempotent |
| Repeated report/create requests exceed rate policy | Throttled safely |
| Account switch leaves prior account's cached feed visible | Cleared |

## Test environment and migration gates

Before any migration:

1. Establish the authoritative migration source of truth and reconcile the existing production migration history without inventing missing migrations.
2. Confirm the approved deployment operator, CLI version, migration role, and review process.
3. Obtain an isolated test database or equivalent safe preview environment; production is not a test target.
4. Export and review the complete relevant schema, RLS policies, grants/default privileges, triggers, functions, and storage policies.
5. Apply candidate changes only in the isolated environment.
6. Run all positive/negative RLS tests and existing private chat, group, status, and Community regression tests.
7. Review schema/grant diffs and obtain explicit production approval before deployment.

If no isolated database is available, stop at the design/review stage. Do not work around this gate by applying SQL to production.

## API/UI connection gate

The browser may call a World Feed API only after all of these are true:

- The API contract and response allow-list are reviewed.
- Authenticated identity is derived server-side.
- RLS and grants pass the full test matrix.
- Report/block/mute operations are private and authorization-tested.
- Pagination, rate limits, idempotency, retry, and stale-response handling are tested.
- No private chat or unrelated profile data is included in feed responses.
- Existing ICHU CHAT regression tests pass.

Until then, the UI must keep its "Not connected" state, disabled posting controls, and truthful empty state. Never insert demo/sample posts into a real user's feed.

## Scope and non-changes

This document is not a migration, API implementation, or security certification. No SQL, Supabase project settings, grants, RLS policies, Edge Functions, secrets, or production data have been changed. The existing `clever-task` function is outside this work and must remain untouched.
