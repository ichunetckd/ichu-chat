# ICHU LIVE World Feed — Isolated Schema Proposal

Status: proposal only. This file is not a SQL migration. No database objects, policies, grants, functions, secrets, or production data were changed.

## Design objective

Provide public discussion posts without reusing the existing private-chat `messages` table. Keep private chats, groups, statuses, and existing Community behavior isolated. The browser must never receive a service-role key or be trusted to set author identity, moderation state, timestamps, or visibility.

## Proposed ownership boundary

Use a dedicated `ichu_live` schema if the configured Supabase Data API can expose it safely and the project migration process supports it. Otherwise use dedicated `public.ichu_live_*` tables with explicit grants and policies. The choice must be validated against the actual PostgREST exposed-schema configuration before implementation.

All writes that require moderation, rate limiting, or privileged transitions should pass through narrowly scoped trusted server functions. Direct client writes should be limited to operations whose authorization can be fully enforced by RLS and database constraints.

## Logical entities

| Entity | Purpose | Sensitive boundary |
|---|---|---|
| `live_posts` | Public text posts and approved media references | Author identity and visibility enforced server-side |
| `live_reactions` | Reactions unique per user/post/type | User may change only own reaction |
| `live_user_controls` | Per-user block and mute preferences | Only the controlling user may read/manage |
| `live_reports` | Private reports against posts/accounts | Reporter and authorized moderation roles only |
| `live_moderation_actions` | Review outcomes and reason codes | Moderator-only; immutable audit trail |
| `live_appeals` | Appeals and review state | Appellant and assigned authorized reviewers only |

This is a logical inventory, not an approved physical schema. Column types, foreign keys, retention, indexes, and constraints must be finalized after the source-of-truth migration workflow and isolated test database are established.

## Post contract

The API may return only an explicit allow-list:

- Stable post ID.
- Server-derived author display name and permitted avatar URL.
- Post body and approved media references.
- Server-created timestamp.
- Aggregate reaction counts and the current viewer's reaction state, if authorized.
- Minimal moderation-safe status needed by the UI.

Never include phone numbers, email addresses, auth metadata, private profile fields, report details, moderator notes, block/mute relationship details, storage secrets, or internal risk scores.

The client may submit only post content and allowed media references. The server derives the author from the authenticated session and sets timestamps, visibility, and moderation state.

## Authorization model

- Public read applies only to posts explicitly approved for public visibility.
- Draft, pending-review, removed, and restricted posts are not public.
- Authors may edit/delete only their own eligible posts; moderation state and audit fields are not client-editable.
- Reactions are unique by (post, authenticated user, reaction type); retries are idempotent.
- Reports are private and cannot be enumerated by other ordinary users.
- Block/mute controls are private to their owner and applied server-side before returning feed results.
- Moderator capabilities are separate from ordinary authenticated-user permissions; moderator identity cannot be self-assigned.
- Administrative service credentials remain server-side only.

## Feed query and indexes

Use keyset pagination with a stable server-defined ordering, for example `created_at DESC, id DESC`. Cursor contents are opaque to the client and validated server-side. Do not use client-provided author IDs, arbitrary sort expressions, or unbounded page sizes.

Candidate indexes to validate with query plans:

- Public eligible posts ordered by `created_at DESC, id DESC`.
- Reactions by `post_id` and unique viewer tuple.
- User controls by `owner_user_id` and target user.
- Reports by moderation state and creation time, visible only to authorized reviewers.

Do not create indexes before query plans and expected scale are reviewed in an isolated database.

## Retention and privacy

- Define post deletion and media cleanup behavior before launch.
- Reports and moderation audit records need a documented retention period and restricted access.
- Block/mute lists must not be exposed in feed payloads or public profiles.
- Nearby discovery is not part of this feed schema; exact coordinates must never be stored or returned by default.
- Media upload must use a dedicated bucket/path policy and verify ownership, content type, size, and moderation state before public delivery.

## Required verification before SQL

1. Confirm authoritative migration source, migration operator, CLI version, and approval process.
2. Confirm whether an isolated Supabase database/branch can be used and its cost.
3. Verify Data API exposed schemas and function privileges.
4. Export current Community policies/grants/triggers/functions for regression comparison.
5. Produce physical DDL and RLS only after the above gates.
6. Run the complete RLS negative-test matrix from `ICHU_LIVE_WORLD_FEED_RLS_RELEASE_GATE.md`.
7. Test private chat, groups, status, Community, storage, notifications, and account-switch regressions.
8. Obtain explicit production approval after review; no automatic production migration.

## Current non-implementation statement

No `ichu_live` schema or table exists as a result of this proposal. No SQL was run. The World Feed remains a disconnected UI preview. Existing private-chat backend and the `clever-task` Edge Function remain untouched.
