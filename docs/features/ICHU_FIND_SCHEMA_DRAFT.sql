/*
ICHU FIND — DATABASE SCHEMA / RLS REVIEW DRAFT
STATUS: REVIEW ONLY. DO NOT RUN OR DEPLOY.
This is illustrative documentation, not a migration. No database objects have
been created and no SQL in this file has been executed.

SOURCE OF TRUTH:
docs/features/ICHU_FIND_DATABASE_SECURITY_REVIEW.md
This draft intentionally uses the same table names, columns and status values
as that review. Any future change must update both documents together.

Security principles:
- Public listings expose only optional broad locality text; never GPS, exact
  street address, phone number, email address or private contact details.
- Contact requests and reports are private to their participants.
- Moderator authority lives in a dedicated private schema, not profile metadata
  or chat-scoped community_moderators.
- Clients cannot set moderation state, reviewer identity or audit records.
- No production migration, grants, bucket, policy, trigger, RPC or Edge Function
  is authorized by this draft.
*/

-- Illustrative only. Do not uncomment/run without isolated-project review.
--
-- CREATE TABLE public.find_listings (
--   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
--   owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
--   listing_type text NOT NULL CHECK (listing_type IN ('lost', 'found')),
--   category text NOT NULL,
--   title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 100),
--   description text NOT NULL CHECK (char_length(btrim(description)) BETWEEN 1 AND 1500),
--   area_label text CHECK (area_label IS NULL OR char_length(btrim(area_label)) <= 80),
--   media_path text,
--   status text NOT NULL DEFAULT 'pending'
--     CHECK (status IN ('pending', 'published', 'resolved', 'closed', 'removed')),
--   expires_at timestamptz NOT NULL,
--   created_at timestamptz NOT NULL DEFAULT now(),
--   updated_at timestamptz NOT NULL DEFAULT now(),
--   reviewed_at timestamptz,
--   reviewed_by uuid REFERENCES auth.users(id),
--   CHECK (expires_at > created_at)
-- );
--
-- CREATE INDEX find_listings_public_browse_idx
--   ON public.find_listings (status, expires_at, created_at DESC);
-- CREATE INDEX find_listings_owner_idx
--   ON public.find_listings (owner_id, created_at DESC);
-- CREATE INDEX find_listings_filter_idx
--   ON public.find_listings (listing_type, category, status, expires_at);

-- Contact requests are visible only to requester and listing owner.
--
-- CREATE TABLE public.find_contact_requests (
--   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
--   listing_id uuid NOT NULL REFERENCES public.find_listings(id) ON DELETE CASCADE,
--   requester_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
--   owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
--   message text CHECK (message IS NULL OR char_length(btrim(message)) <= 500),
--   status text NOT NULL DEFAULT 'pending'
--     CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled', 'closed')),
--   created_at timestamptz NOT NULL DEFAULT now(),
--   updated_at timestamptz NOT NULL DEFAULT now(),
--   CHECK (requester_id <> owner_id)
-- );
--
-- CREATE UNIQUE INDEX find_contact_requests_one_pending_idx
--   ON public.find_contact_requests (listing_id, requester_id)
--   WHERE status = 'pending';

-- Reports are private; reporter can read only their own report.
--
-- CREATE TABLE public.find_listing_reports (
--   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
--   listing_id uuid NOT NULL REFERENCES public.find_listings(id) ON DELETE CASCADE,
--   reporter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
--   category text NOT NULL CHECK (category IN
--     ('scam', 'unsafe', 'personal_information', 'misleading', 'harassment', 'other')),
--   details text CHECK (details IS NULL OR char_length(details) <= 1000),
--   status text NOT NULL DEFAULT 'open'
--     CHECK (status IN ('open', 'reviewing', 'actioned', 'dismissed')),
--   created_at timestamptz NOT NULL DEFAULT now(),
--   reviewed_at timestamptz,
--   reviewed_by uuid REFERENCES auth.users(id)
-- );
--
-- CREATE UNIQUE INDEX find_listing_reports_one_open_idx
--   ON public.find_listing_reports (listing_id, reporter_id)
--   WHERE status IN ('open', 'reviewing');

-- Moderator registry and audit are proposals only. The schema must not be
-- exposed to anon/authenticated clients; no direct client grants or policies.
--
-- Canonical moderator objects: private.ichu_find_moderators and
-- private.ichu_find_moderation_audit (see MODERATOR_AUTHORITY.md).
-- Do not expose schema "private" through the Supabase Data API.
--
-- CREATE SCHEMA IF NOT EXISTS private;
-- CREATE TABLE private.ichu_find_moderators (
--   user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
--   role text NOT NULL CHECK (role IN ('moderator', 'admin')),
--   active boolean NOT NULL DEFAULT true,
--   created_at timestamptz NOT NULL DEFAULT now(),
--   created_by uuid REFERENCES auth.users(id),
--   revoked_at timestamptz,
--   revoked_by uuid REFERENCES auth.users(id),
--   reason text
-- );
-- CREATE TABLE private.ichu_find_moderation_audit (
--   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
--   actor_id uuid NOT NULL REFERENCES auth.users(id),
--   action text NOT NULL CHECK (action IN
--     ('approve', 'reject', 'hide', 'restore', 'resolve_report',
--      'appoint_moderator', 'revoke_moderator')),
--   target_type text NOT NULL CHECK (target_type IN ('listing', 'report', 'moderator')),
--   target_id uuid NOT NULL,
--   reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 3 AND 500),
--   created_at timestamptz NOT NULL DEFAULT now()
-- );

-- RLS POLICY INTENT — NOT EXECUTABLE SQL
--
-- find_listings:
--   SELECT: signed-in members see published, unexpired rows; owner additionally
--           sees own rows in every state.
--   INSERT: trusted write path sets owner_id=auth.uid(), status='pending',
--           expiry within the server-defined maximum; ignore client review fields.
--   UPDATE: owner may edit own pending/closed/resolved content only. Editing a
--           published item sends it back to pending through trusted code.
--   DELETE: no direct client delete in v1; close instead.
--
-- find_contact_requests:
--   SELECT: requester_id=auth.uid() OR owner_id=auth.uid().
--   INSERT: requester_id=auth.uid(); derive owner_id from listing; listing must
--           be published and unexpired; requester cannot be listing owner.
--   UPDATE: requester may cancel pending; owner may accept/decline pending;
--           either participant may close accepted. Enforce transitions atomically.
--   DELETE: no direct client delete.
--
-- find_listing_reports:
--   SELECT: reporter_id=auth.uid() only.
--   INSERT: reporter_id=auth.uid(); reject reports on own listing.
--   UPDATE/DELETE: no client access; moderation is audited server-side.
--
-- private.ichu_find_moderators / private.ichu_find_moderation_audit:
--   No anon/authenticated usage or table grants. Server-side functions verify
--   active moderator status, validate allowed actions and append audit records
--   atomically. Never trust a client-supplied role or UUID.

-- REQUIRED TESTS BEFORE ANY IMPLEMENTATION
-- 1. Anonymous users cannot create or read any listing.
-- 2. A cannot create a listing as B or read B's pending listing.
-- 3. A cannot publish, remove, or edit B's listing or change review fields.
-- 4. Expired listings are excluded from browse results.
-- 5. A cannot read, accept, decline or cancel B's contact request.
-- 6. Requester cannot forge owner_id; owner cannot contact themselves.
-- 7. Reporter cannot read another report or alter report review status.
-- 8. Listing owner cannot report own listing.
-- 9. Ordinary users cannot query moderator registry or write audit records.
-- 10. A community moderator has no ICHU FIND authority unless separately appointed.
-- 11. Private media cannot be read by guessing another owner's object path.
-- 12. Existing chats, groups, status, calls and Community behavior remain unchanged.
--
-- Open decisions before implementation:
-- - Whether browse is signed-in-only (this draft assumes yes).
-- - Final category allowlist and trusted write/moderation endpoint.
-- - Retention/deletion rules and appeal workflow.
-- - Isolated test environment, storage policies, grants, rate limits and audit.

-- REPORT MODERATION ACCESS
-- Ordinary clients read only their own reports. Moderator report queues are
-- fetched only by a protected server-side endpoint after checking the active
-- moderator registry; do not add a broad client SELECT policy for moderators.


/*
CANONICAL V1 ALIGNMENT — supersedes any conflicting earlier wording above.
Still REVIEW ONLY. Do not execute or deploy.

Canonical table names:
  public.find_listings
  public.find_contact_requests
  public.find_listing_reports
  private.ichu_find_moderators
  private.ichu_find_moderation_audit

Canonical v1 fields to include in any future reviewed migration:
  find_listings.event_date date NULL
  find_listings.owner_review_note text NULL
  find_contact_requests.expires_at timestamptz NOT NULL

Canonical stored states (exact values):
  listing: pending, published, resolved, closed, removed
  contact request: pending, accepted, declined, cancelled, closed
  report: open, reviewing, actioned, dismissed

“Needs changes” and “Rejected” are owner-facing presentation outcomes, not
stored listing states. Needs changes remains pending with a safe
owner_review_note; rejected maps to removed with a safe owner-facing note.
Contact expiry is computed from server-managed expires_at; do not store an
'expired' state. Browse is authenticated-member-only; “public” means visible
to signed-in ICHU members, not anonymous internet users.

The only moderator authority is the dedicated private registry. Community
moderator membership never grants ICHU FIND permissions. Keep private schema
out of the Supabase Data API and deny direct client access.

Proposed write operations: create_listing, update_own_listing,
create_contact_request, transition_contact_request, create_listing_report,
moderator_review_listing, moderator_review_report, admin_manage_moderator.
Browse/detail/my-list reads are RLS-protected queries or narrowly scoped
read endpoints; they are not automatically RPCs. Implementation remains
pending isolated free-tier security testing and separate approval.

Media upload is deferred in v1 unless a secure processing and EXIF-stripping
path is verified to fit the free-only constraint. No bucket is created.
No SQL has been run; no production objects or existing ICHU CHAT behavior
may be changed by this draft.
*/
