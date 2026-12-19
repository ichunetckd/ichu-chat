# ICHU FIND — Canonical v1 contract decisions and reconciliation

Status: PROPOSED CANONICAL BASELINE — documentation only; not implemented.
Branch: `development/super-app-foundation`.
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
- Add optional `event_date date`; it is an approximate date only and must not contain time or precise location.
- Add optional bounded `owner_review_note text` for safe owner-visible explanations. Never put confidential moderator discussion here.
- No phone, email, exact address, coordinates, or public storage URL fields.

Canonical contact fields:
- `id`, `listing_id`, `requester_id`, `owner_id`, `message`, `status`, `expires_at`, `created_at`, `updated_at`.
- Owner is derived from the listing on the server; requester is derived from the session.

Canonical report fields:
- `id`, `listing_id`, `reporter_id`, `category`, `details`, `status`, `created_at`, `reviewed_at`, `reviewed_by`.
- Reporter identity and details are not disclosed to the listing owner.

## 2. Canonical state machines

### Listing status

Stored values:
- `pending`: awaiting moderation or review after an edit.
- `published`: approved and visible to signed-in members while unexpired.
- `resolved`: owner says the item was recovered/returned; hidden from browse.
- `closed`: owner withdrew/closed the notice; hidden from browse.
- `removed`: moderator/admin removed the notice; hidden from browse.

Presentation and transitions:
- “Needs changes” is not a stored status. It is `pending` with a non-empty `owner_review_note`.
- “Rejected” is a presentation label for `removed` with an owner-safe note.
- Requesting changes returns the listing to `pending` and sets the safe note.
- Removing/rejecting sets `removed` and a safe owner note.
- Approval sets `published`, `reviewed_at`, and `reviewed_by` server-side.
- Editing a published listing hides it from browse and returns it to `pending`; clear the previous review note.
- Only the owner may move their own published listing to `resolved` or `closed`. Owners cannot set `published` or `removed`.

### Contact request status

Stored values:
- `pending`, `accepted`, `declined`, `cancelled`, `closed`.

Expiry and transitions:
- A pending request is expired when server-managed `expires_at` has passed. Do not add an `expired` stored state.
- Proposed duration is 7 days from creation; this is a product recommendation, not an approved or active rule.
- Expired requests are excluded from active inbox/outbox and cannot be accepted.
- A new request requires a published, unexpired listing. Prevent duplicate pending requests with a partial unique index.
- Requester: `pending → cancelled`.
- Listing owner: `pending → accepted` or `pending → declined`.
- Either participant: `accepted → closed`.
- No reopening and no client-supplied arbitrary status.

### Report status

Stored values:
- `open`, `reviewing`, `actioned`, `dismissed`.
- Reporter sees only their own report's safe status label.
- Moderation transitions and review metadata are server-only and audited.

## 3. Category and content safety proposal

Stable stored category keys, translated by the app locale:
- `documents`, `keys`, `electronics`, `bags`, `jewellery`, `clothing`, `pets`, `other`.

This allowlist is proposed, not yet approved. “Documents” must not invite identity-document numbers, bank cards, passports, or images containing personal data; v1 has no document-image upload. Pet notices must not reveal a home address, exact location, or phone number. Do not permit categories or listings for weapons, controlled items, drugs, cash/financial instruments, or other prohibited goods. “Other” receives the same human moderation. Reject unsafe content rather than silently recategorizing it.

## 4. Expiry, abuse limits and retention proposal

These are recommendations from `ICHU_FIND_V1_PRODUCT_DECISIONS_PROPOSAL.md`, not approved settings or active server rules:
- Listing default 14 days; maximum 30 days from creation or latest approved renewal.
- An owner may request one renewal while published; it returns to `pending` and expiry resets only after approval.
- Contact request expiry: 7 days while pending.
- Suggested initial closed-test ceilings: 3 listing creations, 10 contact requests and 5 reports per account per rolling 24 hours; at most one pending contact request and one open report per account/listing pair.
- Suggested retention: expired/resolved/closed listings 30 days; removed-listing evidence 90 days; contact requests 90 days after closure/expiry; reports/evidence 180 days after resolution; minimal moderator audit 1 year.
- Retention periods require privacy/legal review, account-deletion handling and explicit product approval before implementation. Do not run deletion jobs based on this proposal.
- Apply limits server-side; do not collect device fingerprints. IP limits are optional only if privacy-preserving and genuinely free.

## 5. Moderator authority and appeals

Use only the dedicated ICHU FIND moderator registry in the private schema.
- Do not reuse Community moderator membership.
- Client metadata, frontend flags, hardcoded UUIDs, or shared browser secrets never grant authority.
- Moderators may review listings/reports but cannot appoint/revoke moderators.
- Only a separately authorized admin may manage appointments.
- Every moderation action is audited atomically.
- A moderator cannot review their own listing or report.
- “Needs changes” uses `pending` plus a safe owner note; removal uses `removed` plus a safe owner note.
- An appeal workflow is not yet specified sufficiently for implementation. Keep appeals unavailable until an independently reviewed workflow prevents the original reviewer from deciding their own appeal.

## 6. Browse and authentication

V1 browse is signed-in-only. “Public” in product copy means visible to other authenticated ICHU CHAT members, not anonymous internet visitors.
- Browse returns only `published` and unexpired records.
- Owners may additionally see their own records in any allowed state.
- Contact requests, reports, moderation notes and private media are never part of browse responses.

## 7. Canonical operation inventory

Writes and privileged operations:
- `create_listing`
- `update_own_listing`
- `create_contact_request`
- `transition_contact_request`
- `create_listing_report`
- `moderator_review_listing`
- `moderator_review_report`
- `admin_manage_moderator` (admin-only)

Reads:
- Member browse/detail/own-listings and contact inbox/outbox are RLS-protected queries or narrowly scoped read endpoints.
- Moderator queue is a protected server-side read endpoint; never grant direct client access to the private registry or report queue.
- `list_public_listings`, `get_public_listing`, `list_my_listings`, and `list_my_contact_requests` are screen-level labels, not approved database RPC names.
- Any new Edge Function must be separately reviewed and approved. Do not alter existing `clever-task`.

## 8. Media and accepted-contact handoff

- Photo upload is disabled/hidden in v1 unless safe content sniffing, decode/re-encode, resizing and EXIF/GPS removal are verified within a genuinely free environment. No raw image upload as a fallback.
- The proposed private bucket remains uncreated; no public object URLs.
- Accepting a contact request changes only its request state. V1 must not automatically create a chat, reuse a chat ID, or alter existing chat membership. A later chat handoff requires a separate security review and explicit approval.

## 9. Decisions still requiring explicit product approval

- Category allowlist and prohibited-category rules.
- Listing/contact expiry values and renewal policy.
- Account rate limits.
- Retention schedule, account deletion and any legal/safety holds.
- Review-note wording and appeal workflow.
- Whether v1 launches without photos and without automatic chat handoff (recommended here).
- Whether moderator/admin appointments can be bootstrapped securely at zero cost.

## 10. Implementation gates and status

Do not begin backend implementation until all documents are reconciled, the remaining product decisions are approved, and a genuinely free isolated test environment is verified. Do not use production as a test sandbox.
No SQL has been executed; no ICHU FIND database objects, Storage bucket, policies, RPCs, Edge Functions, or UI have been created or deployed. No paid resource has been started.
