# ICHU FIND — RLS, Storage and RPC security contract

Status: DESIGN REVIEW ONLY. Not executable SQL and not deployed.
Branch: development/super-app-foundation.

This document defines security behavior that implementation must satisfy. It does
not authorize production schema changes, grants, buckets, policies, RPCs, or
Edge Functions. No existing ICHU CHAT objects may be changed for this feature.

## 1. General deny-by-default rules

- Enable RLS on every new exposed table before granting API access.
- Revoke unnecessary table privileges from `anon` and `authenticated`; RLS
  does not replace SQL privileges.
- Grant only the minimum table/column operations required by the client.
- Do not grant clients direct writes to moderation fields, audit records, or
  private moderator registry objects.
- Avoid broad `FOR ALL` policies. Define separate SELECT, INSERT, and UPDATE
  policies, and no client DELETE policy in v1.
- For UPDATE, validate both the old row (USING) and resulting row (WITH CHECK).
- Never put service-role credentials in browser code, PWA assets, or logs.
- Do not modify existing chat/community RLS, tables, Storage policies, triggers,
  or Edge Functions.

## 2. Table policy contract

### public.find_listings

SELECT:
- Authenticated members may read published rows only while `expires_at > now()`.
- The owner may additionally read their own rows in any allowed status.
- Pending, rejected/removed, and expired rows belonging to other members must
  not be observable through direct table queries or error messages.

INSERT:
- Prefer a narrow create-listing server endpoint/RPC.
- Derive owner identity from the authenticated session; never trust owner_id
  supplied by the client.
- Force initial status to pending and set timestamps/expiry server-side.
- Reject unknown categories, blank text, oversized content, invalid expiry,
  and private contact/location data in public fields.

UPDATE:
- Owner may edit only permitted content fields on their own pending/closed/
  resolved listing.
- Do not allow owner to alter id, owner_id, status, reviewed_at, reviewed_by,
  created_at, or server-managed expiry fields.
- Editing a published listing must atomically hide it from browse and return it
  to pending through trusted server code.
- Moderation transitions are only through the protected moderation endpoint.

DELETE:
- No direct client delete in v1. Provide a close action; retention/deletion is a
  separate trusted and audited process.

### public.find_contact_requests

SELECT:
- Only requester and listing owner may read the request.
- Do not expose private request messages in public listing queries.

INSERT:
- Derive requester from auth session and owner from the selected listing.
- Require listing published and unexpired; reject self-contact.
- Enforce one pending request per requester/listing and apply rate limits.

UPDATE:
- Requester may cancel only their own pending request.
- Listing owner may accept or decline only a pending request addressed to them.
- Either participant may close an accepted request.
- No reopening or arbitrary status assignment. Use an atomic state-transition
  endpoint to avoid race conditions.

DELETE:
- No direct client delete in v1.

### public.find_listing_reports

SELECT:
- Ordinary clients may read only reports they submitted.
- Moderators access the review queue only through a protected server-side
  endpoint that checks the active moderator registry. Do not create a broad
  client SELECT policy for moderator access.

INSERT:
- Derive reporter identity from auth session.
- Reject self-reports, nonexistent listings, invalid categories, and oversized
  details. Apply rate limits and duplicate-open-report protection.

UPDATE/DELETE:
- No direct client update or delete. Moderation actions must be authorized and
  audited server-side.

## 3. Private moderator and audit objects

Canonical names:
- `private.ichu_find_moderators`
- `private.ichu_find_moderation_audit`

Requirements:
- Keep the schema outside the Supabase Data API exposed-schema list.
- No direct table privileges for anon/authenticated.
- Server authorization derives the actor from the verified request, never from
  an actor_id or user_id argument supplied by the browser.
- Moderator can review content but cannot appoint/revoke moderators.
- Only an explicitly appointed admin can manage moderator appointments.
- Revocation must take effect on the next server authorization check.
- Audit insert and state transition occur atomically; audit is append-only for
  application actors.
- Prevent moderators from reviewing their own listing/report.
- Do not reveal reporter identity to listing owners.

## 4. Storage contract — proposed private bucket

Proposed bucket name: `ichu-find-media` (not created).

Object key convention:
`<authenticated-user-uuid>/<listing-uuid>/<random-object-id>.webp`

Upload:
- Authenticated owner only; validate first path segment against auth.uid().
- Confirm the listing belongs to that owner and is eligible for an upload.
- Allow only JPEG, PNG, or WebP after server-side content sniffing; MIME header
  alone is not trustworthy.
- Proposed maximum 5 MB per image; reject SVG, HTML, executable, and document
  formats in v1.
- Generate object IDs server-side; do not permit path traversal or overwrite
  another user's object.

Read:
- Ordinary member may read an image only when its parent listing is published
  and unexpired.
- Owner may read their own listing images.
- Moderator review access uses a protected server endpoint and short-lived
  signed URL; never make the bucket public.
- Guessing another user's object path must not grant access.

Privacy:
- Strip EXIF GPS metadata before publication where feasible.
- Never request device GPS permission for v1; broad area is manually entered.
- Remove public URL fields from listing payloads; store object path only.
- Define deletion/retention behavior before launch.

## 5. RPC / Edge Function contract

Keep the public API small:
- create_listing
- create_contact_request
- transition_contact_request
- create_listing_report
- moderator_review_listing
- moderator_review_report
- admin_manage_moderator (admin-only)

For every operation:
- Verify the Supabase JWT and derive auth.uid() server-side.
- Validate all inputs and allowed state transitions.
- Use parameterized SQL; do not concatenate user input into SQL.
- Use transactions for multi-row changes and audit insertion.
- If SECURITY DEFINER is required, use a fixed safe search_path, fully qualify
  object names, minimize owner privileges, revoke default PUBLIC execution,
  and grant execution only to the intended role.
- Return generic not-found/denied responses where necessary to avoid leaking
  private record existence.
- Rate-limit create/contact/report actions; RLS alone is not a rate limiter.
- Log security-relevant outcomes without logging private message bodies,
  credentials, tokens, or unnecessary personal data.

Do not implement these endpoints by changing the existing `clever-task`
function. A new isolated endpoint must be separately reviewed and approved.

## 6. Required verification before any release

- Test as anon, A, B, C, active moderator, revoked moderator, admin, and a
  Community-only moderator.
- Test direct REST/Data API calls, not only the UI.
- Test forged owner_id, requester_id, reporter_id, actor_id, reviewer fields,
  status transitions, and object paths.
- Test simultaneous approve/reject and accept/cancel requests.
- Test image upload with spoofed MIME types and oversized files.
- Confirm no private fields, GPS metadata, reporter identity, or contact
  messages leak into public listing responses.
- Confirm existing Chats, Groups, Status, Calls, Community, and push behavior
  are unchanged.
- Record actual isolated-project test results; documentation review is not a
  substitute for execution.

## 7. Open decisions

- Final category allowlist and content moderation rules.
- Whether listing creation is limited per account/day and exact rate limits.
- Image resizing/EXIF stripping implementation that can run within free limits.
- Retention, account deletion, appeals, and moderator incident handling.
- Exact server-side endpoint implementation and its free-tier resource limits.

Until an isolated test environment and all release gates are available, keep
this feature as documentation only. No production changes are authorized.


## Canonical v1 alignment (supersedes conflicting earlier wording)

The canonical objects are `public.find_listings`, `public.find_contact_requests`,
`public.find_listing_reports`, `private.ichu_find_moderators`, and
`private.ichu_find_moderation_audit`.

Stored states are fixed: listings `pending/published/resolved/closed/removed`;
contact requests `pending/accepted/declined/cancelled/closed`; reports
`open/reviewing/actioned/dismissed`. “Needs changes” is a presentation label
for a pending listing with a safe owner-visible `owner_review_note`; “Rejected”
maps to removed with a safe owner-facing note. Contact expiry is computed from
server-managed `expires_at`, not a stored expired state.

The listing record includes optional `event_date date` and nullable
`owner_review_note text`; contact requests include server-managed
`expires_at timestamptz`. Browse is signed-in-only; “public” means visible to
authenticated ICHU members only. Community moderators never inherit FIND
permissions; only the dedicated private registry grants FIND moderator access.

The proposed write-operation inventory is: `create_listing`,
`update_own_listing`, `create_contact_request`,
`transition_contact_request`, `create_listing_report`,
`moderator_review_listing`, `moderator_review_report`, and
`admin_manage_moderator`. Read operations remain RLS-protected queries or
narrowly scoped read endpoints, not implied RPCs. Media upload is deferred
unless safe processing and EXIF removal are verified within the free-only
constraint. No production changes are authorized.
