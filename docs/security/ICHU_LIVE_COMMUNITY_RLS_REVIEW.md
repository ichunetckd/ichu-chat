# ICHU LIVE — Community Authorization Review and Release Gate

**Review date:** 2026-12-22
**Project:** `vgnxiqsyupcqdojbwrlq` (read-only inspection)
**Branch:** `feature/ichu-live-foundation`
**Status:** Findings documented only. No production SQL, policies, functions, data, or settings were changed.

## Executive summary

The existing Community RLS policies contain several self-comparisons where an inner alias is compared to itself (for example, `cm.chat_id = cm.chat_id` or `s.chat_id = s.chat_id`) instead of being correlated to the row being protected. These predicates do not enforce the intended same-community boundary.

This is a security release blocker for connecting ICHU LIVE to the existing Community backend. Depending on the policy, a user who has a moderator record in any community may satisfy checks intended to require moderation in the specific community being accessed. An open-community setting may also be treated as sufficient without matching the target chat. This is a policy review finding, not a claim that an exploit has been performed.

## Confirmed policy predicates requiring correction

The following policy expressions were read from `pg_policies` in the production project:

| Table | Policy | Observed predicate | Intended correlation |
|---|---|---|---|
| `chat_members` | Community admins add approved join requests | `cm.chat_id = cm.chat_id` | `cm.chat_id = chat_members.chat_id` |
| `chat_members` | Community members join open communities | `s.chat_id = s.chat_id` | `s.chat_id = chat_members.chat_id` |
| `community_join_requests` | Owners review join requests | `cm.chat_id = cm.chat_id` | `cm.chat_id = community_join_requests.chat_id` |
| `community_join_requests` | Users request community membership | `s.chat_id = s.chat_id` | `s.chat_id = community_join_requests.chat_id` |
| `community_join_requests` | Users view own join requests or owners review | `cm.chat_id = cm.chat_id` | `cm.chat_id = community_join_requests.chat_id` |
| `community_moderators` | Read community moderators | `cm.chat_id = cm.chat_id` | `cm.chat_id = community_moderators.chat_id` |
| `community_reports` | Community admins update reports | `cm.chat_id = cm.chat_id` | `cm.chat_id = community_reports.chat_id` |
| `community_reports` | Members report community content | `cm.chat_id = cm.chat_id` | `cm.chat_id = community_reports.chat_id` |
| `community_reports` | Reporter and community admins view reports | `cm.chat_id = cm.chat_id` | `cm.chat_id = community_reports.chat_id` |
| `messages` | Community owner moderates messages | `cm.chat_id = cm.chat_id` | `cm.chat_id = messages.chat_id` |

The actual SQL policy definitions must be re-read immediately before preparing a migration. Do not apply these substitutions blindly: review the entire policy expression and preserve owner, member, request-status, and self-ownership checks.

## Other reviewed security properties

- RLS is enabled on the inspected Community tables.
- `private.is_chat_member(uuid)` is a SECURITY DEFINER SQL function with an empty search_path and checks both the requested chat ID and `auth.uid()`.
- `private.community_audience_visible(text,text)` is SECURITY DEFINER with an empty search_path and compares the target user's own preferences to the requested audience.
- `community_member_preferences` only exposes another member's location preferences when `show_location = true` and the viewer shares a Community membership. Keep location discovery opt-in; do not expose coordinates or exact live location.
- `community_reports` and moderation actions need same-chat moderator authorization and should not be exposed to ordinary members beyond submitting their own reports / reading their own report status.

## Required test matrix before any policy migration

Test through real authenticated sessions (not only SQL run as the database owner):

1. User A is a member of Community A only.
2. User B is a moderator of Community B only.
3. User C is the owner of Community C only.
4. User D is an unrelated authenticated user with no community membership.
5. Anonymous user.
6. A user with no moderator record anywhere.

For each role, test read, insert, update, and delete against:
- `chat_members`
- `community_join_requests`
- `community_moderators`
- `community_reports`
- `messages` with `chat_type='community'`

Required negative cases:
- Moderator B must not review requests, reports, members, or messages for Community A or C.
- A member of A must not read moderator-only records or reports for B or C.
- A user must not self-join a private, approval-only, invite-only, group, or unrelated chat by exploiting an open Community elsewhere.
- A user must not promote themselves or another user to moderator.
- A report's `chat_id`, `message_id`, and `reported_user_id` must refer to a consistent target within the same Community.
- A user must not update a message's sender, chat, moderation status, or other privileged fields through a broad UPDATE policy.
- Users must not discover members who have not opted in to location/profile discovery.

## ICHU LIVE architecture decision

Do not treat ICHU LIVE as a new `chat_type` or silently reuse the current global Community chat for all LIVE features.

Recommended staged design:
1. Keep the current ICHU LIVE preview shell isolated from production data.
2. Repair and test the existing Community authorization model in an isolated test environment before reusing its membership/reporting model.
3. Design separate LIVE data entities for public posts, rooms, events, RSVPs, reports, and moderation. Every entity must have explicit owner/host/member boundaries and RLS.
4. Start with text-only public World posts after policy tests pass. Do not enable audio/video, location discovery, or public people search in the same release.
5. Add Realtime only after access policies and expected subscription volume are reviewed. Realtime is not an authorization substitute.
6. Keep private chats, existing calls, `clever-task`, Auth, Storage buckets, and production records unchanged.

## Next safe engineering task

Prepare a migration proposal in the feature branch only after the full current policy definitions are re-fetched and reviewed. Test it against an isolated database or disposable local Supabase stack. Do not run DDL against production while the Supabase Preview branch is disabled and no isolated test database is available.

## Documentation basis

Supabase's current RLS guide states that authorization should be enforced in database policies for every client-accessible table, and its RLS examples use correlated row predicates. See:
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/docs/guides/getting-started/the-supabase-way-to-build


## Additional Supabase security advisor observations

The project's Supabase Security Advisor was also read on 2026-12-22:
- `public.message_push_deliveries`: RLS enabled but no policies exist (INFO). This generally means client access is denied unless access is intentionally provided through a trusted server-side path; verify its intended use before changing it.
- `public.test_ichu`: RLS enabled but no policies exist (INFO). Confirm whether this is a disposable test table and whether it should be archived or retained.
- Leaked password protection is disabled (WARN). This is an Auth hardening recommendation; it is not required for the ICHU LIVE preview shell. Review separately before changing sign-in behavior.


## Fresh policy-definition recheck (2026-12-22)

The full current definitions for the five affected tables were re-fetched from `pg_policies` on 2026-12-22. The same ten self-comparisons listed above remain present. The recheck also confirms that policy review must consider **all policies for each command**, not only the malformed expression.

Important Postgres behavior: the affected policies are marked `PERMISSIVE`. Multiple permissive policies for the same role and command are combined with OR semantics; a separate permissive policy can therefore continue granting access even after one malformed policy is corrected. The remediation must inventory every policy on each affected table/action, then consolidate or deliberately constrain the complete authorization expression. Do not assume that fixing the ten predicates alone closes the access path.

Specific additional observations from the re-fetched definitions:

- `messages` has distinct SELECT, INSERT, UPDATE, and DELETE policies. Its SELECT policy intentionally includes sender-self and chat-owner paths as well as membership/audience paths; each path needs an explicit product decision and cross-community test.
- The community moderation UPDATE policy has an owner path and a moderator path. The moderator path's chat comparison is uncorrelated. UPDATE must also preserve protected columns; row-level `USING` / `WITH CHECK` alone may not be enough to restrict which columns a client can change, so review grants and use a controlled server-side moderation operation or column-level privileges if needed.
- The community report INSERT policy checks that the caller is a member of *some* chat because its membership subquery is self-correlated. It does not currently prove that the caller belongs to the report's target chat.
- The join-request INSERT policy's approval-mode lookup is also self-correlated and does not prove that the request targets a chat configured for approval.
- The open-community INSERT policy has the same problem: the open setting is not correlated to the target chat.

These are authorization-logic findings from policy text, not evidence that unauthorized access was attempted or observed. Before a migration, re-read definitions again, inspect grants and constraints, and test via authenticated API sessions in an isolated database.

## Release gate update

A policy patch is not accepted merely because the self-comparisons disappear. It must also demonstrate that no other permissive policy, table grant, RPC, view, trigger, or server endpoint reopens the same cross-community path. The test matrix above is mandatory. Production remains unchanged.


## Effective table privilege review (2026-12-22)

A read-only check of effective table privileges and the underlying ACLs found that the `anon`, `authenticated`, `postgres`, and `service_role` roles all have `TRUNCATE` on each of these tables: `chat_members`, `community_join_requests`, `community_moderators`, `community_reports`, and `messages`. The ACL entries are explicit for each listed role; this is not inferred from RLS.

Additional effective privileges for `authenticated`:
- `chat_members`: SELECT, INSERT, DELETE (no UPDATE).
- `community_join_requests`: SELECT, INSERT, UPDATE, DELETE.
- `community_moderators`: SELECT, INSERT, UPDATE, DELETE.
- `community_reports`: SELECT, INSERT, UPDATE, DELETE.
- `messages`: SELECT, INSERT, UPDATE, DELETE.

For these five tables, `anon` has no effective SELECT/INSERT/UPDATE/DELETE privilege, but does have the TRUNCATE privilege shown above. PostgreSQL TRUNCATE is not governed by row-level security. The presence of the privilege is therefore a database-hardening issue that must be reviewed. This inspection did not demonstrate a way to invoke TRUNCATE through the app's exposed Data API; PostgREST's ordinary table endpoints do not provide a direct TRUNCATE operation. Before changing grants, inspect exposed schemas, every executable RPC, and any server-side SQL execution path. Remove unnecessary TRUNCATE grants from client-facing roles in a reviewed migration, then verify effective privileges again.

The review also confirmed:
- `private.is_chat_member(uuid)` and `private.community_audience_visible(text,text)` are SECURITY DEFINER functions with empty search_path and are executable by authenticated users; their inspected bodies are scoped to the supplied chat / caller's own preference.
- `private.validate_message_reply()` is a SECURITY DEFINER trigger function with empty search_path; it rejects a reply target from another chat.
- `public.set_community_message_moderation()` is a non-SECURITY-DEFINER trigger function. It resets community content edits to pending review and checks moderator/owner identity before accepting moderation-field-only changes.
- The `messages` table has three non-internal triggers: moderation guard, push notification trigger, and same-chat reply validation. Do not modify these casually; the push trigger targets the existing message-push Edge Function, not `clever-task`.

## Additional release gates

1. Inspect all explicit and inherited ACLs (including PUBLIC), default privileges, exposed schemas, RPC execute grants, and any server-side SQL execution route.
2. Verify whether the broad TRUNCATE ACLs are reachable from any client-facing or callable server route. Remove them from `anon` and `authenticated` if not required, only via a separately reviewed migration.
3. Verify that authenticated DML grants are intentionally required on moderator/report/request tables; RLS must deny all unauthorized row paths and updates to privileged columns.
4. Re-test effective privileges after any grant change. RLS tests alone do not validate SQL privileges.


## API schema and function ACL recheck (2026-12-22)

A further read-only catalog check examined schema USAGE and function EXECUTE privileges for the current `public` and `private` schemas.

Observed results:
- `authenticated` has USAGE on the `private` schema; `anon` does not.
- `private.community_audience_visible(text,text)` is SECURITY DEFINER, has an empty search_path, and has EXECUTE privilege for both `anon` and `authenticated`. The lack of `anon` schema USAGE prevents direct name resolution through normal SQL/API access unless some other privileged wrapper is involved. Keep the function body and grants under review.
- `private.is_chat_member(uuid)` is SECURITY DEFINER with an empty search_path; authenticated has EXECUTE, anon does not.
- `private.validate_message_reply()` is a trigger function; neither anon nor authenticated has direct EXECUTE. It remains attached as a database trigger.
- `public.is_chat_member(uuid)` is SECURITY DEFINER but neither anon nor authenticated has EXECUTE.
- `public.set_community_message_moderation()` is a trigger function, not SECURITY DEFINER. Its catalog EXECUTE privilege is present for anon/authenticated, but trigger functions cannot be invoked as ordinary RPC functions.

The database session returned NULL for the `pgrst.db_schemas` and related PostgREST runtime settings. Therefore this SQL inspection does **not** establish the configured Data API exposed-schema list. Do not conclude that `private` is or is not exposed based on these NULL settings. Verify the Data API exposed schemas in the Supabase project settings before any release decision.

This check is catalog evidence only; it did not invoke any function through HTTP/PostgREST and did not change privileges, schema settings, functions, or data.


## Follow-up: Security Advisor table ACL inspection (2026-12-22)

Read-only catalog inspection of the two INFO findings found:

| Table | RLS | Policies | Client ACL observation |
|---|---:|---:|---|
| `public.message_push_deliveries` | Enabled | 0 | `anon` and `authenticated` have TRUNCATE, REFERENCES, and TRIGGER ACL entries; no ordinary SELECT/INSERT/UPDATE/DELETE entries. |
| `public.test_ichu` | Enabled | 0 | `anon` and `authenticated` have TRUNCATE, REFERENCES, and TRIGGER ACL entries; no ordinary SELECT/INSERT/UPDATE/DELETE entries. |

Both tables are owned by `postgres`. The inspection found no user-defined triggers attached to either table. This does not prove there is no server-side code path or privileged function that can access them.

Interpretation and safe handling:
- The no-policy INFO finding is consistent with RLS denying ordinary row access, but the broad TRUNCATE ACL remains a separate hardening concern because TRUNCATE bypasses RLS.
- Do not add a permissive policy to `message_push_deliveries` merely to silence the advisor. First trace the trusted message-push delivery path and determine whether client roles need any access at all.
- `test_ichu` appears to be a test-named table, but its purpose and retention requirements have not been confirmed. Do not drop it or grant access based on its name.
- No DDL, grants, policies, rows, or Auth settings were changed.

The leaked-password-protection advisor warning remains a separate Auth hardening decision. It was not changed because it may affect existing password sign-in behavior and requires explicit review.


## Trace of `message_push_deliveries` server-side access (2026-12-22)

A read-only inspection traced the INFO finding to the existing push-notification pipeline.

### Confirmed path

1. `public.messages` has an AFTER INSERT trigger named `message_insert_push_notification`.
2. The trigger calls `supabase_functions.ichu_message_push_vault()`, a SECURITY DEFINER trigger function with an empty search_path.
3. That function reads the `ichu_push_webhook_secret` from Vault and posts the inserted message event to the `message-push` Edge Function. The webhook secret is sent in the `x-ichu-webhook-secret` header.
4. The active `message-push` Edge Function is version 8, has JWT verification disabled, but explicitly rejects requests without the configured webhook secret.
5. The Edge Function reads chat/member/profile/push-subscription data and uses the server-side Supabase secret key (the `sb_secret_` key from `SUPABASE_SECRET_KEYS.default`) to reserve a delivery row with POST, mark it sent with PATCH, or remove a failed reservation with DELETE.
6. The delivery table has columns `message_id`, `recipient_id`, `status`, `created_at`, and `delivered_at`. Its primary key is `(message_id, recipient_id)`; the status check permits `processing` and `sent`.

A catalog search of ordinary SQL function/procedure bodies found no direct SQL function reference to `message_push_deliveries`. The table has no user-defined triggers attached. The inspected `message-push` Edge Function is therefore the identified application write path; this does not rule out other privileged paths not represented in the inspected catalog/code.

### Security interpretation

- Zero client-facing RLS policies and no ordinary SELECT/INSERT/UPDATE/DELETE grants for `anon` or `authenticated` are consistent with the design: the delivery ledger is server-managed, not a client-readable table.
- Do **not** add client policies or DML grants to silence the Security Advisor. Doing so would unnecessarily expose notification-delivery metadata and could let clients interfere with deduplication.
- The Edge Function's webhook secret check is essential because `verify_jwt=false`. Preserve that authentication gate; do not weaken it.
- The server-side Supabase secret key must remain exclusively in Edge Function secrets and must never be exposed to browser/PWA code.
- The earlier TRUNCATE ACL entries for client roles remain a separate hardening concern. This trace does not prove a client can invoke TRUNCATE through PostgREST. Inspect the actual Data API exposed schemas, RPCs, default privileges, and any alternate SQL execution routes before preparing a narrowly scoped grant-revocation migration.
- `test_ichu` remains unexplained; its ownership, no-policy state, and client ACLs were observed, but its purpose and any trusted server-side use still need tracing.

No function, trigger, secret, policy, grant, row, or Edge Function was changed. `clever-task` was not inspected or modified as part of this trace.


## ACL provenance and default-privilege review (2026-12-22)

A read-only catalog inspection identified a likely common source for the repeated client ACL entries.

- All seven inspected public tables (`chat_members`, `community_join_requests`, `community_moderators`, `community_reports`, `messages`, `message_push_deliveries`, and `test_ichu`) are owned by `postgres`.
- Their ACL entries for `anon` and `authenticated` were granted by `postgres`.
- The current default table privileges for objects created by role `postgres` in schema `public` include `Dxtm` for `anon`, `authenticated`, and `service_role`. In PostgreSQL ACL notation these are TRUNCATE (`D`), REFERENCES (`x`), TRIGGER (`t`), and MAINTAIN (`m`); they do not include ordinary SELECT/INSERT/UPDATE/DELETE.
- The current per-table ACLs also contain additional DML privileges on some Community tables, so the default ACL alone does not explain every privilege. The delivery table's service_role DML privileges are likewise broader than the default entry.

This is strong evidence that at least the repeated TRUNCATE/REFERENCES/TRIGGER/MAINTAIN grants are inherited from the `postgres` role's public-schema default privileges, rather than being unique to one table. It is not a complete historical audit of who changed the default ACL or when.

### Recommended hardening review (not applied)

1. Confirm which deployment/migration role creates public tables and whether any application feature depends on client-side REFERENCES, TRIGGER, TRUNCATE, or MAINTAIN privileges. Ordinary browser/PWA clients should not need these privileges.
2. Review the default privileges for both `postgres` and `supabase_admin` creation paths; do not change one role while overlooking the other.
3. Prepare a reviewed migration to revoke unnecessary client default privileges and remove unnecessary existing per-table grants from `anon` and `authenticated`. Preserve the service-role/server path and table-owner rights.
4. Recheck every affected table with `aclexplode` / effective privilege tests, then run authenticated and anonymous negative tests through the Data API.
5. Verify that future tables created by the actual migration role no longer inherit unwanted client privileges.

No default ACL, table ACL, grant, policy, or other production setting was changed. The authoritative migration workflow and exact deployment role still need confirmation before a migration can be safely prepared.


## Historical webhook-secret literal and current runtime verification (2026-12-22)

A deeper read-only review of the migration ledger found that migration `20261215152109_add_message_push_notifications` originally created the message INSERT webhook trigger with a literal value in the `x-ichu-webhook-secret` header. The literal is intentionally not reproduced in this report.

Important qualification:
- This is a historical value stored in `supabase_migrations.schema_migrations.statements`, not evidence by itself that an unauthenticated app user can retrieve it.
- Catalog privilege checks show `anon` and `authenticated` have no USAGE on `supabase_migrations` and no SELECT privilege on `schema_migrations`. The ordinary client roles therefore cannot directly read this migration ledger through normal SQL privileges.
- The current live trigger is no longer the original literal-header trigger. It calls `supabase_functions.ichu_message_push_vault()`, which retrieves the secret named `ichu_push_webhook_secret` from Vault at runtime and sends it in the request header.
- The current Vault secret metadata shows that this named secret was created on 2026-12-18, after the original migration on 2026-12-15. The Edge Function is active at version 8 and validates the incoming header against its `CALL_PUSH_WEBHOOK_SECRET` environment variable. Secret values were not read, printed, or compared, so equality/current validity is not independently confirmed here.

### Risk assessment and action

This is a historical secret-retention finding, not a confirmed public disclosure or confirmed active-secret compromise. The later Vault-backed trigger is a safer runtime design, and the migration ledger is not readable by ordinary anon/authenticated roles according to the inspected grants.

Recommended follow-up: verify through the Supabase dashboard's secret-management UI that the Vault value and Edge Function `CALL_PUSH_WEBHOOK_SECRET` are the same newly generated value, and that the old migration literal is no longer accepted. If that cannot be confirmed, rotate both sides together using a controlled change and test a real notification end-to-end. Do not paste either secret into chat, source control, or SQL migration text.

No secret value was queried or displayed from Vault or Edge Function environment configuration. No secret, trigger, Edge Function, migration, grant, or production setting was changed.
