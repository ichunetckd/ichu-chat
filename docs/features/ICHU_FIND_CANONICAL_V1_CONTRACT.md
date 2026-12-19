# ICHU FIND — Canonical v1 contract decisions and reconciliation

Status: PROPOSED CANONICAL BASELINE — documentation only; not implemented.
Branch: development/super-app-foundation.
This document resolves naming and scope drift for future review. It does not authorize SQL, deployment, paid services, or production changes.

## 1. Canonical table and field names

Use the names already present in the schema/security review drafts:
- `public.find_listings`
- `public.find_contact_requests`
- `public.find_listing_reports`
- `private.ichu_find_moderators`
- `private.ichu_find_moderation_audit`

Canonical listing fields for v1:
- `id`, `owner_id`, `listing_type`, `category`, `title`, `description`, `area_label`, `media_path`, `status`, `expires_at`, `created_at`, `updated_at`, `reviewed_at`, `reviewed_by`.
- Add `event_date date` as an optional approximate date, because the approved screen flow needs it. It must not contain time or precise location.
- Add `owner_review_note text` as an optional, bounded, safe-to-disclose explanation for the owner when changes are requested or a listing is rejected. Never store confidential moderator discussion in this field.
- No phone, email, exact address, coordinates, or public storage URL fields.

Canonical contact fields:
- `id`, `listing_id`, `requester_id`, `owner_id`, `message`, `status`, `created_at`, `updated_at`.
- Owner is derived from the listing on the server; requester is derived from the session.

Canonical report fields:
- `id`, `listing_id`, `reporter_id`, `category`, `details`, `status`, `created_at`, `reviewed_at`, `reviewed_by`.
- Reporter identity and details are not disclosed to the listing owner.

## 2. Canonical state machines

### Listing status

Stored values:
- `pending`: awaiting moderation or awaiting review after an edit.
- `published`: approved and visible to signed-in members while unexpired.
- `resolved`: owner says the item was recovered/returned; hidden from browse.
- `closed`: owner withdrew/closed the notice; hidden from browse.
- `removed`: moderator/admin removed the notice; hidden from browse.

Presentation:
- “Needs changes” is not a stored status. It is a pending listing with a non-empty `owner_review_note`.
- “Rejected” is a presentation label for a removed listing with an owner-safe `owner_review_note`. This preserves the existing stored status vocabulary.
- A moderator requesting changes returns the listing to `pending` and sets `owner_review_note`.
- A moderator removing/rejecting a listing sets `removed` and a safe owner note.
- A successful approval sets `published`, `reviewed_at`, and `reviewed_by` server-side.
- Editing a published listing hides it from browse and returns it to `pending`; clear the old review note.
- Only the owner may move their own published listing to `resolved` or `closed`. Owners cannot set `published` or `removed`.

### Contact request status

Stored values:
- `pending`, `accepted`, `declined`, `cancelled`, `closed`.

Expiry:
- Do not add an `expired` status in v1. A pending request is treated as expired when its server-managed expiry timestamp has passed; it is excluded from active inbox/outbox and cannot be accepted. The exact duration must be set before implementation.
- Add a server-managed `expires_at timestamptz` to the contact request schema if this behavior is approved.
- A new request can be created only for a published, unexpired listing. Duplicate pending requests are prevented by a partial unique index.

Allowed transitions:
- Requester: `pending → cancelled`.
- Listing owner: `pending → accepted` or `pending → declined`.
- Either participant: `accepted → closed`.
- No reopening; no client-supplied arbitrary status.

### Report status

Stored values:
- `open`, `reviewing`, `actioned`, `dismissed`.
- Reporter sees only their own report's safe status label.
- Moderation transitions and review metadata are server-only and audited.

## 3. Moderator authority

Use only the dedicated ICHU FIND moderator registry in the private schema.
- Do not reuse Community moderator membership.
- Do not allow client metadata or frontend flags to grant authority.
- Moderators can review listings/reports but cannot appoint/revoke moderators.
- Only a separately authorized admin can manage appointments.
- Every moderation action is audited atomically.
- A moderator cannot review their own listing or report.

## 4. Browse and authentication

V1 browse is signed-in-only, consistent with the schema/security review. Public in product copy means visible to other authenticated ICHU CHAT members, not anonymous internet visitors.
- Listing browse returns only `published` and unexpired records.
- Owners may additionally see their own records in any stored state.
- Contact requests, reports, moderation notes, and private media are never part of browse responses.

## 5. Canonical operation inventory

Writes and privileged operations:
- `create_listing`
- `update_own_listing` (proposed; add to the RLS/RPC contract before implementation)
- `create_contact_request`
- `transition_contact_request`
- `create_listing_report`
- `moderator_review_listing`
- `moderator_review_report`
- `admin_manage_moderator` (admin-only)

Reads:
- Member listing browse/detail/own-listings and contact inbox/outbox are read-only queries protected by RLS, or narrow read endpoints if field projection cannot be made safe.
- Moderator review queue is a protected server-side read endpoint; never grant direct client access to the private registry or report queue.
- The screen/API contract's `list_public_listings`, `get_public_listing`, `list_my_listings`, and `list_my_contact_requests` are screen-level operation labels, not yet approved database RPC names.
- If an Edge Function is required for moderator queue access, it must be a separate new function, reviewed and approved independently. Do not alter existing `clever-task`.

## 6. Media decision

Image upload is optional and deferred unless a genuinely free and secure processing route is verified.
- Proposed bucket remains private and uncreated.
- No direct public object URLs.
- If content sniffing, safe decode/re-encode, resizing, and EXIF/GPS removal cannot be verified within free limits, v1 ships without image upload.
- The create-listing form must hide/disable photo upload in that case and clearly explain the limitation.

## 7. Decisions still requiring explicit product approval

These items are not silently decided by the technical contract:
- Final category allowlist and translations.
- Listing maximum lifetime (security review suggests 30 days).
- Contact-request expiry duration.
- Per-account/IP rate limits and anti-spam thresholds.
- Exact review-note wording and appeal path.
- Retention/deletion schedule for listings, reports, contact requests, images, and audit history.
- Whether an accepted request should open a private ICHU CHAT conversation automatically; only do this after a separately reviewed integration.
- Whether the v1 moderator/admin appointments can be managed safely without any paid dependency.

## 8. Required document updates before implementation

Update these documents together after approval:
- `ICHU_FIND_DESIGN.md`: remove the obsolete suggestion that Community moderators may moderate ICHU FIND; dedicated registry only.
- `ICHU_FIND_DATABASE_SECURITY_REVIEW.md` and `ICHU_FIND_SCHEMA_DRAFT.sql`: add `event_date`, `owner_review_note`, and contact-request `expires_at`; document presentation mapping for “Needs changes”/“Rejected”.
- `ICHU_FIND_RLS_STORAGE_RPC_CONTRACT.md`: add the owner update operation and ensure it resets published listings to pending; specify read projection and moderator queue endpoint.
- `ICHU_FIND_SCREEN_API_CONTRACT.md`: use the canonical operation inventory and distinguish screen-level reads from actual RPCs.
- `ICHU_FIND_USER_WORKFLOW.md`: align status labels and state transitions with this document.
- `ICHU_FIND_SECURITY_TEST_PLAN.md`: test review-note visibility, expiry behavior, and all allowed/forbidden transitions.

Do not begin implementation until these changes are reviewed together and the free isolated test environment requirement is met.

## 9. Implementation status

All decisions here remain a proposed documentation baseline. No SQL has been executed; no ICHU FIND database objects, Storage bucket, policies, RPCs, Edge Functions, or UI have been created or deployed. No paid resource has been started.
