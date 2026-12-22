# ICHU LIVE — Database Preflight and Schema Review Checklist

**Status:** Review checklist only. No SQL migration is supplied or authorized.
**Date:** 2026-12-22
**Branch:** `feature/ichu-live-foundation`

## Purpose

Provide a repeatable gate before anyone creates ICHU LIVE tables or applies RLS/grant changes. The first release is a separate, authenticated, text-only World Feed. Existing private chats and Community are not to be repurposed as LIVE storage.

## Gate 0 — Environment and authority

- [ ] Identify the canonical source for the existing Supabase migration history and all 20 currently applied versions.
- [ ] Confirm the exact Supabase CLI version and the documented local/remote command workflow.
- [ ] Confirm who owns schema changes, who may deploy, and how approvals are recorded.
- [ ] Decide whether the repository will adopt `supabase/migrations/`; document a reviewed baseline/catch-up plan before creating files there.
- [ ] Obtain explicit approval before provisioning a separate test project if it creates cost or external resources.
- [ ] Confirm that the test environment is isolated from production Auth, Storage, Realtime, Edge Functions, webhooks, and push delivery.
- [ ] Use disposable test identities and synthetic content only.
- [ ] Do not run mutation tests on the production project.

**Stop condition:** If source-of-truth, deployment authority, or isolation is unclear, stop before SQL or project creation.

## Gate 1 — Schema inventory and naming collisions

Export from the isolated target and review:
- [ ] Existing tables, views, materialized views, sequences, enums, domains, extensions, and schemas.
- [ ] Existing columns, types, defaults, nullability, generated expressions, identity properties, and collations.
- [ ] Primary keys, unique constraints, foreign keys, check constraints, exclusion constraints, and deferrability.
- [ ] Index definitions, partial predicates, included columns, and duplicate/overlapping indexes.
- [ ] Existing triggers and trigger function definitions.
- [ ] Existing functions, overloads, ownership, SECURITY DEFINER status, search_path, and EXECUTE grants.
- [ ] RLS enabled/forced state and every policy for every command.
- [ ] Table, column, schema, sequence, and function grants.
- [ ] Default privileges for every role that may create schema objects.
- [ ] PostgREST exposed schemas and API settings, confirmed from the actual environment.
- [ ] Realtime publication membership and Storage bucket/policies only if the proposed feature truly needs them.

Check proposed names for collisions before choosing final names:
- [ ] `live_posts`
- [ ] `live_post_reactions`
- [ ] `live_post_reports`
- [ ] `live_moderators`
- [ ] `live_user_blocks`
- [ ] `live_user_mutes`
- [ ] `live_appeals`
- [ ] `live_moderation_audit`

These are conceptual names from design documents, not evidence that the tables exist.

## Gate 2 — Data minimization and integrity

For every proposed column, record purpose, sensitivity, writer, reader, retention, and deletion behavior.

- [ ] Author/reporter/appellant identity is derived from the authenticated session on the server.
- [ ] Foreign keys point to the intended account/post/case and use deliberate ON DELETE behavior.
- [ ] Required text fields have database-level length limits and sensible normalization rules.
- [ ] Country and language are optional user-selected filters, not inferred precise location.
- [ ] No precise coordinates, phone number, email, device identifier, private chat ID, or unnecessary profile snapshot is stored.
- [ ] Status, visibility, reviewer identity, resolution, timestamps, and audit fields cannot be forged by ordinary clients.
- [ ] Unique constraints enforce idempotency where required (for example one current reaction per user/post and one block/mute pair).
- [ ] Report/appeal duplicate and cooldown rules are explicit and do not prevent legitimate separate cases.
- [ ] Retention and deletion behavior is defined for posts, reports, appeals, blocks, mutes, and audit events.
- [ ] No user-generated content is copied into logs or analytics without a defined privacy and retention need.

## Gate 3 — Authorization and privilege design

- [ ] RLS is enabled on every table reachable through an exposed API schema.
- [ ] Every SELECT/INSERT/UPDATE/DELETE policy is reviewed as a complete set; permissive policies combine with OR semantics.
- [ ] Ownership checks are correlated to the target row and use verified `auth.uid()`.
- [ ] No authorization decision trusts editable profile metadata or client-supplied role/actor IDs.
- [ ] Client table and column grants are minimal; RLS alone is not treated as a grant boundary.
- [ ] No client role receives unnecessary TRUNCATE, REFERENCES, TRIGGER, MAINTAIN, schema CREATE, or broad function EXECUTE privileges.
- [ ] Block/mute rows are private to their owner; target users cannot discover who blocked or muted them.
- [ ] Reports, moderator queues, appeals, internal notes, and audit events have separate least-privilege access rules.
- [ ] Moderation and appeal decisions use narrow trusted server-side operations with explicit role checks and audit records.
- [ ] SECURITY DEFINER functions have a safe fixed search_path, minimal owner privileges, schema-qualified references, and explicit authorization.
- [ ] Service-role secrets remain server-side and are never embedded in browser bundles, source maps, or PWA assets.
- [ ] Default privileges are reviewed for the actual migration owner so new objects do not inherit broad client permissions.

## Gate 4 — Query, pagination, and abuse controls

- [ ] Feed index supports the chosen stable ordering and cursor (for example timestamp plus UUID) after query-plan review.
- [ ] Foreign-key columns and real filter columns are indexed only where query plans justify them.
- [ ] Block/mute filtering occurs before pagination, counts, search results, and realtime delivery.
- [ ] Hidden/removed/unpublished rows cannot leak through cursors, aggregates, counts, search, or subscriptions.
- [ ] Post creation, reactions, reports, and appeals have server-side rate limits and payload bounds.
- [ ] Duplicate submissions are idempotent or return a safe duplicate response.
- [ ] Query plans are tested with realistic synthetic volume; avoid unbounded feed reads.
- [ ] Realtime is disabled for the first release unless a separate authorization and privacy review approves it.

## Gate 5 — Required isolated test identities

Seed at least:
- User A: ordinary signed-in account.
- User B: unrelated ordinary signed-in account.
- Moderator M: explicitly provisioned test moderator.
- Anonymous client: no access token.
- Optional second moderator M2 for separation-of-duty appeal tests.

Create synthetic posts and cases owned by A and B. Never use real user data or production identifiers.

### Positive controls

- [ ] A can create and read their own eligible public post under the agreed sign-in policy.
- [ ] B can read only published public posts permitted by the product rule.
- [ ] A can create/remove their own reaction.
- [ ] A can submit a report and see only a safe receipt for that report.
- [ ] A can manage only A's own block/mute settings.
- [ ] A can submit and view only A's own appeal status.
- [ ] M can perform only documented moderation actions within the explicitly granted scope.

### Negative controls

- [ ] Anon cannot enumerate, create, react, report, block, mute, appeal, or inspect private moderation data.
- [ ] A cannot forge B as author/reporter/appellant or alter protected fields.
- [ ] A cannot read B's blocks, mutes, reports, appeals, or internal notes.
- [ ] A cannot grant moderator role, change role scope, or call moderator-only operations.
- [ ] A cannot hide/remove a post or resolve a report/appeal.
- [ ] M cannot access or act beyond the moderator scope.
- [ ] Hidden/removed posts cannot leak through pagination, counts, search, or realtime.
- [ ] No client can TRUNCATE tables or mutate server-only audit/ledger rows.
- [ ] A failed or timed-out mutation does not produce a false success state.
- [ ] Repeated requests do not create duplicate records or inconsistent state.

## Gate 6 — Regression and release evidence

- [ ] Existing private chats, groups, messages, replies, reactions, receipts, and push notifications pass regression tests.
- [ ] Existing Community authorization tests pass independently; Community RLS findings are not assumed fixed by LIVE.
- [ ] Five-language UI copy parity passes for Malayalam, English, Arabic, Hindi, and Urdu.
- [ ] Arabic/Urdu RTL and Malayalam/English/Hindi layouts are manually reviewed on Android Chrome/PWA.
- [ ] Offline, retry, double-tap, slow network, and expired-session states are tested.
- [ ] Save schema snapshot, policy/grant snapshot, migration diff, test output, query plans, and reviewer approval as release evidence.
- [ ] A rollback plan and backup/restore check are documented.
- [ ] Explicit user approval is obtained for the exact production migration and deployment window.

## Stop / no-go conditions

Stop if any of the following occurs:
- Unknown migration source or deployment authority.
- No isolated database or accidental production connection.
- Unexpected client privilege, broad permissive policy, exposed internal record, or cross-user data leak.
- Any unexplained function privilege or SECURITY DEFINER authorization path.
- Feed count/cursor/search/realtime leakage after block/mute filtering.
- Existing private-chat or Community regression.
- Missing rollback plan or missing explicit production approval.

## Explicit non-actions

- This checklist is not executable SQL and does not create tables.
- No migration, RLS policy, grant, function, trigger, Edge Function, Auth setting, secret, or production data is changed.
- No test project or Supabase branch is created.
- No production deployment is authorized.
- The `clever-task` Edge Function remains out of scope and must not be modified.
