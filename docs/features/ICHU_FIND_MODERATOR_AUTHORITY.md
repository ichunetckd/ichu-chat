# ICHU FIND — moderator authority and review workflow

Status: DESIGN ONLY — not deployed, no roles or tables created.
Parent documents:
- `docs/features/ICHU_FIND_DESIGN.md`
- `docs/features/ICHU_FIND_DATABASE_SECURITY_REVIEW.md`

## Decision

Use a dedicated database-backed moderator registry in a non-exposed schema, checked by narrowly scoped server-side authorization functions. Do not use client-editable profile metadata, a frontend flag, a hardcoded UUID, or Community chat moderator membership.

This is preferred for v1 because moderator removal can take effect on the next database authorization check without waiting for an access token to be refreshed. Do not add a custom Auth Hook/JWT claim for v1; that adds operational complexity and token-staleness considerations without a clear need.

## Proposed private objects

All objects below are proposals only.

### `private.ichu_find_moderators`
- `user_id uuid primary key references auth.users(id) on delete cascade`
- `role text not null check (role in ('moderator','admin'))`
- `active boolean not null default true`
- `created_at timestamptz not null default now()`
- `created_by uuid nullable references auth.users(id)`
- `revoked_at timestamptz nullable`
- `revoked_by uuid nullable references auth.users(id)`
- `reason text nullable` (bounded, internal only)

Rules:
- Schema is not exposed through the Supabase Data API.
- No direct SELECT/INSERT/UPDATE/DELETE grants to `anon` or `authenticated`.
- No client-facing CRUD endpoints.
- Initial admin assignment happens only through a documented trusted project-owner operation after identity verification.
- Admin role can appoint/revoke moderators; moderator cannot appoint/revoke anyone.
- Avoid a hardcoded founder UUID in SQL or application source.

### `private.ichu_find_moderation_audit`
- id uuid primary key default gen_random_uuid()
- actor_id uuid not null references auth.users(id)
- action text not null from a fixed allowlist (approve, reject, hide, restore, resolve_report, appoint_moderator, revoke_moderator)
- target_type text not null (listing, report, moderator)
- target_id uuid not null
- reason text not null, bounded
- created_at timestamptz not null default now()

Audit is append-only for application actors. No client read access. Any retention/export policy must be decided before launch.

## Authorization function requirements

Create a small private authorization function (exact SQL to be drafted only after schema and privilege review):
- Returns true only when `auth.uid()` maps to an active moderator/admin row.
- For admin-only actions, additionally requires role='admin'.
- Uses `SECURITY DEFINER` only where necessary, with a fixed empty or tightly controlled `search_path`, fully qualified object names, and minimal owner privileges.
- Revoke default PUBLIC execution; grant execute only to the required database role(s).
- Never accepts a caller-supplied user ID as the identity being authorized; derive identity from the authenticated request.
- Does not expose the moderator registry or internal audit data to the client.
- Must be tested against recursive RLS and privilege-escalation paths.

## Review workflow

1. Member submits a lost/found listing. Server sets owner and pending status.
2. Owner sees “പരിശോധന കാത്തിരിക്കുന്നു” / localized equivalent.
3. Moderator dashboard fetches pending queue through a protected server-side endpoint.
4. Moderator checks listing text, category, image, personal information, scams, prohibited goods, and location exposure.
5. Moderator approves or rejects with a required internal reason. Public rejection reason is a separate, safe, user-facing field.
6. Approval atomically sets status='published', reviewed_at, reviewed_by, and inserts an audit event.
7. Editing a published listing returns it to pending and removes it from public browse until reviewed again.
8. Members can report a listing. Reports are private to the reporter and moderation team.
9. Moderator may hide a listing immediately pending review; permanent removal requires a reason and audit entry.
10. Admin appoints/revokes moderators. Revocation takes effect immediately on subsequent server authorization checks.

## Separation of duties and safety

- Moderators cannot appoint other moderators or change roles.
- Admin actions are separately logged.
- For high-impact action (permanent removal, moderator appointment/revocation), require a reason.
- Do not let a moderator review their own listing or report.
- Do not reveal reporter identity to the listing owner.
- Do not display private contact-request messages in public listing views.
- Keep internal notes separate from user-visible rejection messages.
- Add rate limits for listing creation, contact requests, and reports.
- Provide an appeal/re-review path; do not silently delete a member's content.

## Operational access

V1 moderator dashboard should be a protected, minimal web view; the UI is not the security boundary. Every read and write must be authorized on the server/database.

Before appointing any moderator:
- Verify the person's identity and explicit consent.
- Explain access to pending listings, images, reports, and private contact requests.
- Require confidentiality and safe-handling expectations.
- Provide immediate revocation.
- Start with the smallest possible moderator set.

Do not appoint the project owner or any named person automatically; no identity/consent assumption is made here.

## Required tests

- Ordinary authenticated user cannot read moderator registry or audit.
- User cannot self-appoint or self-promote by editing profile metadata.
- Inactive moderator is denied on the next server request.
- Moderator cannot appoint/revoke roles.
- Admin can appoint/revoke; each action creates an audit row.
- Moderator cannot approve own listing.
- Unauthorized client cannot invoke moderation RPC/Edge Function.
- Forged actor_id, reviewed_by, reviewed_at, or audit actor values are ignored/rejected.
- Audit events cannot be edited/deleted by moderators or clients.
- Concurrent approve/reject actions cannot create contradictory final states.
- Existing chat/community permissions remain unchanged.

## Release gates

- Project owner approves this authority model.
- Exact migration and function definitions are peer-reviewed.
- Private schema exposure and function grants are verified.
- RLS tests run in an isolated test project with at least two users and anon.
- Moderator dashboard uses server-side authorization only.
- Revocation, audit, and concurrent-action tests pass.
- Separate explicit approval is obtained before any production migration or moderator appointment.

## Supabase references reviewed

- Custom Claims & Role-based Access Control: https://supabase.com/docs/guides/api/custom-claims-and-role-based-access-control-rbac
- Securing your data: https://supabase.com/docs/guides/database/secure-data
- Storage Access Control: https://supabase.com/docs/guides/storage/security/access-control

The custom-claims guide demonstrates a valid alternative, but this design intentionally selects database-backed checks for immediate revocation in v1.