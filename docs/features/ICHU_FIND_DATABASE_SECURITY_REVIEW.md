# ICHU FIND — database and authorization review draft

Status: REVIEW ONLY. No SQL in this document has been executed.
Parent design: `docs/features/ICHU_FIND_DESIGN.md`.

## Scope boundary

This is a separate feature. Do not modify existing `messages`, `chats`, `chat_members`, Community RLS policies, triggers, Storage policies, or existing Edge Functions to ship ICHU FIND.

The current schema inspection confirms that existing Community moderator records are scoped by `chat_id`; they are not a safe global ICHU FIND moderator authority. Do not reuse them as global moderators.

## Proposed first-release behavior

To avoid inventing an administrator role, the first release should use a controlled review workflow:
- Authenticated members can create a listing as `pending`.
- Only its owner can view their pending listing.
- Only published, unexpired listings are visible to ordinary members.
- Publishing, removing, and reviewing are server-controlled actions.
- Until a dedicated moderator authority is approved and implemented, do not expose a public publishing/moderation console and do not auto-publish listings.
- The feature must display a clear “awaiting review” state to the owner.

## Table-level design

### find_listings
Required columns:
- id uuid primary key default gen_random_uuid()
- owner_id uuid not null references auth.users(id) on delete cascade
- listing_type text not null check in ('lost','found')
- category text not null, validated against a server-owned allowlist
- title text not null, trimmed and bounded (1–100 chars)
- description text not null, trimmed and bounded (1–1500 chars)
- area_label text nullable, bounded (0–80 chars), broad locality only
- media_path text nullable, private bucket object path only
- status text not null check in ('pending','published','resolved','closed','removed'), default 'pending'
- expires_at timestamptz not null
- created_at / updated_at timestamptz not null default now()
- reviewed_at timestamptz nullable
- reviewed_by uuid nullable references auth.users(id)

Indexes:
- (status, expires_at, created_at desc) for active public browse
- (owner_id, created_at desc) for owner dashboard
- (listing_type, category, status, expires_at) for filters

Constraints:
- Reject expiry in the past on creation.
- Enforce a server-defined maximum lifetime (recommended 30 days for v1).
- Prevent empty/whitespace-only title and description.
- Reject unknown categories in the trusted write path.
- A public listing must have reviewed_at and reviewed_by set by trusted moderation code; do not permit clients to set these fields.

### find_contact_requests
Required columns:
- id uuid primary key default gen_random_uuid()
- listing_id uuid not null references find_listings(id) on delete cascade
- requester_id uuid not null references auth.users(id) on delete cascade
- owner_id uuid not null references auth.users(id) on delete cascade
- message text nullable, trimmed and bounded (0–500 chars)
- status text not null check in ('pending','accepted','declined','cancelled','closed'), default 'pending'
- created_at / updated_at timestamptz not null default now()

Constraints:
- requester_id must differ from owner_id.
- owner_id must match the listing owner; derive it in trusted code, not from client input.
- At most one pending request per requester/listing (partial unique index).
- Requests can be created only for published, unexpired listings.
- Requester may cancel own pending request; owner may accept/decline; either participant may close an accepted request.

### find_listing_reports
Required columns:
- id uuid primary key default gen_random_uuid()
- listing_id uuid not null references find_listings(id) on delete cascade
- reporter_id uuid not null references auth.users(id) on delete cascade
- category text not null from a fixed allowlist
- details text nullable, bounded (0–1000 chars)
- status text not null check in ('open','reviewing','actioned','dismissed'), default 'open'
- created_at timestamptz not null default now()
- reviewed_at timestamptz nullable
- reviewed_by uuid nullable references auth.users(id)

Constraints:
- Reporter cannot report own listing.
- Avoid duplicate open reports by the same reporter/listing.
- Reporter cannot read other users' reports or change moderation fields.

## RLS policy intent (not executable SQL)

### find_listings
- Enable RLS before exposing the table through the Data API.
- SELECT: authenticated users can read only rows with status='published' and expires_at > now(); owner can additionally read own rows in all states.
- INSERT: authenticated users can insert only with owner_id=auth.uid() and status='pending'. Prefer a narrow RPC/Edge Function that sets owner_id and ignores client-supplied moderation fields.
- UPDATE: owner may edit only own pending/closed/resolved listing fields; do not let owner change owner_id, status to published/removed, reviewed_at, reviewed_by, created_at. Any edit to a published listing should transition it to pending through trusted code, not a client-side status assignment.
- DELETE: no direct client delete in v1; owner closes listing instead. Retention/deletion is a separate trusted operation.

### find_contact_requests
- SELECT: requester or listing owner only.
- INSERT: requester_id must equal auth.uid(); listing must be published and unexpired; owner_id must match listing owner; requester cannot be owner.
- UPDATE: participant-scoped; requester can cancel pending, owner can accept/decline pending, participants can close accepted. Both USING and WITH CHECK are required. Prefer a transaction/RPC to enforce allowed state transitions.
- DELETE: no direct client delete in v1.

### find_listing_reports
- SELECT: reporter only through ordinary client access. Moderators access the queue only through a protected server-side endpoint that verifies the active registry; do not grant direct client table reads.
- INSERT: reporter_id=auth.uid(); listing must exist and not belong to reporter.
- UPDATE/DELETE: no client access in v1; trusted moderation path only.

## Moderator authorization — selected design (not implemented)

Use the dedicated database-backed registry selected in
`ICHU_FIND_MODERATOR_AUTHORITY.md`:
- `private.ichu_find_moderators`
- `private.ichu_find_moderation_audit`

The schema is not exposed through the Supabase Data API. No direct
SELECT/INSERT/UPDATE/DELETE grants are given to `anon` or `authenticated`.
A narrowly scoped protected server-side endpoint checks the active moderator
record and performs moderation plus audit insertion atomically.

Do not use profile metadata, client-supplied role flags, chat-scoped
`community_moderators`, or hardcoded frontend UUIDs. Moderator registry
management is admin-only. Until the protected server-side path is implemented
and tested, all member listings remain pending and no moderation console is
released.

## Storage design

- Dedicated private bucket: `ichu-find-media` (proposed; not created).
- Allowed MIME types: JPEG, PNG, WebP; reject SVG and executable/document formats in v1.
- Enforce a conservative per-file size limit (e.g. 5 MB).
- Object paths include the authenticated owner and listing ID; validate both on upload and read.
- No public bucket or permanent public object URL.
- Remove EXIF GPS metadata before publication where feasible.
- Do not request device location permission; `area_label` is optional manual broad-area text.

## Required adversarial tests before any production migration

1. Anonymous user cannot create, read pending, or mutate listings.
2. User A cannot create a listing with User B as owner.
3. User cannot insert a listing already marked published or removed.
4. User A cannot read User B's pending listing.
5. User cannot update owner_id, reviewer fields, created_at, or moderation status.
6. User cannot publish own listing or bypass review by editing.
7. Published but expired listing is not returned in public browse.
8. User A cannot read, accept, decline, or cancel User B's contact request.
9. Requester cannot forge owner_id in a contact request.
10. Listing owner cannot create a contact request to themselves.
11. Unrelated user cannot read a contact request.
12. Reporter cannot read another user's report or change review status.
13. Listing owner cannot report own listing.
14. Unauthorized user cannot read private media or guess another owner's object path.
15. Existing ICHU CHAT private chats, groups, status, calls, and Community flows are unchanged.

## Report queue access

Ordinary authenticated clients may read only their own reports. Moderators do
not receive a direct client-side SELECT policy on the reports table. A
protected server-side moderation endpoint may retrieve the moderation queue
only after verifying the active moderator registry; it must not expose
reporter identity to listing owners and must audit moderation actions.

## Release gates

- Moderator authority decided and implemented.
- SQL reviewed against current Supabase documentation and actual project schema.
- RLS enabled and tested with at least two distinct authenticated users and an anonymous role in an isolated test project.
- Storage upload/read tests pass.
- No secrets or service-role keys in client code.
- CI, Android Chrome, installed PWA, and existing-chat regression checks pass.
- Production migration is proposed separately for explicit review; this document alone does not authorize deployment.


## Canonical v1 contract override

This section supersedes any conflicting earlier wording. Canonical objects:
`public.find_listings`, `public.find_contact_requests`,
`public.find_listing_reports`, `private.ichu_find_moderators`, and
`private.ichu_find_moderation_audit`.

Listing fields include optional `event_date date` and nullable safe
owner-visible `owner_review_note text`. Contact requests include server-managed
`expires_at timestamptz`. Stored states are listing
`pending/published/resolved/closed/removed`, contact
`pending/accepted/declined/cancelled/closed`, report
`open/reviewing/actioned/dismissed`. “Needs changes” is a presentation label
for pending plus review note; “Rejected” maps to removed plus a safe note.
Contact expiry is computed from expires_at, not stored as an expired state.

Browse is authenticated-member-only. “Public” means visible to signed-in
ICHU members, not anonymous visitors. Community moderators have no ICHU FIND
authority; only the dedicated private registry grants it.

Canonical write operations: create_listing, update_own_listing,
create_contact_request, transition_contact_request, create_listing_report,
moderator_review_listing, moderator_review_report, admin_manage_moderator.
Reads are RLS-protected queries or narrowly scoped read endpoints. Photo
upload is deferred unless secure processing and EXIF removal are verified
within the free-only constraint. This remains documentation only.
