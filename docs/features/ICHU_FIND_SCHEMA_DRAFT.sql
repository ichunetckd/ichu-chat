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
-- CREATE SCHEMA ichu_find_private;
-- CREATE TABLE ichu_find_private.moderators (
--   user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
--   active boolean NOT NULL DEFAULT true,
--   appointed_at timestamptz NOT NULL DEFAULT now(),
--   appointed_by uuid REFERENCES auth.users(id)
-- );
-- CREATE TABLE ichu_find_private.moderation_audit (
--   id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
--   actor_id uuid NOT NULL REFERENCES auth.users(id),
--   listing_id uuid REFERENCES public.find_listings(id) ON DELETE SET NULL,
--   action text NOT NULL,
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
-- ichu_find_private:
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
