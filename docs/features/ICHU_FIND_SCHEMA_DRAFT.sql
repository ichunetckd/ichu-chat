/*
ICHU FIND — DATABASE SCHEMA / RLS REVIEW DRAFT
STATUS: REVIEW ONLY. DO NOT RUN OR DEPLOY.
Target: Supabase PostgreSQL. This file is documentation for human review,
not a migration. No production database changes have been made.

Security principles:
- Public listings expose only broad area text supplied by the owner; never GPS,
  exact street address, phone number, or private contact details.
- Contact requests and reports are private to their participants.
- Moderators are held in a separate private registry; do not reuse
  community_moderators or profile metadata.
- No client-controlled role flags. Moderator operations require separately
  reviewed server-side authorization and audit functions.
- All user-facing text/media must pass validation and moderation before publish.
- Storage bucket/policies, grants, indexes, retention, rate limits and RPCs
  require separate review before implementation.

Preconditions to verify before any future migration:
1. Confirm schema/table names do not collide with existing objects.
2. Confirm auth.uid() and RLS behavior under anon/authenticated/service roles.
3. Decide whether public listing reads should be anonymous or signed-in only.
4. Add strict size/type limits and abuse rate limits at the API boundary.
5. Test every policy with at least two ordinary users, an anon user,
   a listing owner, a reporter, and an authorized moderator.
6. Never run this draft directly in production.
*/

-- Illustrative schema only; do not execute.
-- CREATE SCHEMA IF NOT EXISTS ichu_find_private;

-- Publicly visible listing fields only. Keep contact information out of this table.
-- CREATE TABLE public.ichu_find_listings (
--   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
--   owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
--   listing_type text NOT NULL CHECK (listing_type IN ('lost', 'found')),
--   title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 100),
--   description text NOT NULL CHECK (char_length(description) BETWEEN 5 AND 2000),
--   category text NOT NULL CHECK (char_length(category) BETWEEN 2 AND 60),
--   broad_area text NOT NULL CHECK (char_length(broad_area) BETWEEN 2 AND 100),
--   country_code text CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$'),
--   language_code text,
--   status text NOT NULL DEFAULT 'pending'
--     CHECK (status IN ('pending', 'published', 'resolved', 'rejected', 'removed')),
--   created_at timestamptz NOT NULL DEFAULT now(),
--   updated_at timestamptz NOT NULL DEFAULT now(),
--   expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days')
-- );

-- Private, participant-only contact requests. Do not expose this table publicly.
-- CREATE TABLE public.ichu_find_contact_requests (
--   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
--   listing_id uuid NOT NULL REFERENCES public.ichu_find_listings(id) ON DELETE CASCADE,
--   requester_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
--   owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
--   message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 1000),
--   state text NOT NULL DEFAULT 'open'
--     CHECK (state IN ('open', 'replied', 'closed', 'blocked')),
--   created_at timestamptz NOT NULL DEFAULT now(),
--   CHECK (requester_id <> owner_id)
-- );

-- Private abuse reports. Report details must never be part of public listing reads.
-- CREATE TABLE public.ichu_find_reports (
--   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
--   listing_id uuid REFERENCES public.ichu_find_listings(id) ON DELETE SET NULL,
--   reporter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
--   reason text NOT NULL CHECK (reason IN
--     ('scam', 'unsafe', 'personal_information', 'wrong_category', 'spam', 'other')),
--   details text CHECK (details IS NULL OR char_length(details) <= 1500),
--   state text NOT NULL DEFAULT 'open'
--     CHECK (state IN ('open', 'reviewing', 'actioned', 'dismissed')),
--   created_at timestamptz NOT NULL DEFAULT now()
-- );

-- Private moderator registry: no client-facing INSERT/UPDATE/DELETE policies.
-- Prefer a non-exposed schema and narrowly scoped server-side functions.
-- CREATE TABLE ichu_find_private.moderators (
--   user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
--   active boolean NOT NULL DEFAULT true,
--   appointed_at timestamptz NOT NULL DEFAULT now(),
--   appointed_by uuid REFERENCES auth.users(id)
-- );

-- Append-only moderation audit; writes only through a separately reviewed
-- server-side function. Do not grant direct client writes.
-- CREATE TABLE ichu_find_private.moderation_audit (
--   id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
--   actor_id uuid NOT NULL REFERENCES auth.users(id),
--   listing_id uuid REFERENCES public.ichu_find_listings(id) ON DELETE SET NULL,
--   action text NOT NULL,
--   reason text NOT NULL CHECK (char_length(reason) BETWEEN 3 AND 500),
--   created_at timestamptz NOT NULL DEFAULT now()
-- );

-- RLS intent (policy pseudocode; validate before translating into executable SQL):
--
-- ichu_find_listings:
--   SELECT: published listings only (or signed-in users only, decision pending).
--   INSERT: authenticated user; owner_id = auth.uid(); status forced to pending.
--   UPDATE: owner_id = auth.uid(); only own listing; cannot self-publish,
--           change owner_id, or set privileged states.
--   DELETE: owner may request removal; moderator removal uses audited server path.
--
-- ichu_find_contact_requests:
--   SELECT: requester_id = auth.uid() OR owner_id = auth.uid().
--   INSERT: requester_id = auth.uid(); owner_id must match listing owner;
--           listing must be published; requester cannot contact self.
--   UPDATE: only participants, and only permitted state transitions.
--   DELETE: no client delete; retention/deletion handled by reviewed policy.
--
-- ichu_find_reports:
--   SELECT: reporter_id = auth.uid() for own reports only.
--   INSERT: reporter_id = auth.uid(); rate-limited server-side.
--   UPDATE/DELETE: no client access; moderation through audited server path.
--
-- ichu_find_private.*:
--   No anon/authenticated schema usage or table grants.
--   Server-side functions must verify active moderator membership from this
--   registry, validate allowed actions, and append audit records atomically.

-- Required adversarial tests before implementation:
-- A cannot read B's private contact request or report.
-- A cannot change B's listing, owner_id, or status to published.
-- A cannot create a contact request pretending to be B.
-- An anonymous user cannot read pending/rejected/removed listings.
-- A normal user cannot query moderator registry or write audit records.
-- A community moderator without an ICHU FIND appointment has no FIND powers.
-- Expired listings are not displayed even if status remains published.
-- Listing text and uploaded media cannot reveal exact location/contact data.
