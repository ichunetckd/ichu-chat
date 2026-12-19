# ICHU FIND — first vertical-slice design

Status: design only; not deployed. Target branch: `development/super-app-foundation`.
This document does not create tables, grants, policies, storage buckets, or production UI.

## Goal

A safe lost-and-found board inside ICHU CHAT. Members can publish an item they lost or found, browse active listings, and contact the poster through an in-app relay. It must not expose phone numbers, exact home addresses, or precise live location by default.

## User flow

1. Open ICHU FIND and see active, approved listings.
2. Filter by Lost / Found and category; optional broad area text is a convenience, not a required location.
3. Create a listing with type, category, short title, description, optional broad area, optional photo, and an expiry choice.
4. Preview the listing and its audience before publishing.
5. The server stores it as pending moderation; only approved, non-expired listings appear publicly.
6. Poster can mark it Resolved/Closed or edit it. A material edit returns it to pending review.
7. A viewer can start an in-app contact request without seeing the poster's phone number. The poster can accept/decline; reveal no contact details automatically.
8. Members can report a listing. Moderators review reports and can hide/remove listings with an audit trail.

## Proposed data model (not SQL)

### `find_listings`
- `id` UUID primary key
- `owner_id` UUID, derived from `auth.uid()` by the server/database
- `listing_type` enum/check: `lost` or `found`
- `category` controlled text value
- `title` text, length-limited
- `description` text, length-limited
- `area_label` nullable broad area only (e.g. town/ward); never street address or coordinates
- `media_path` nullable private-storage object path; do not store arbitrary external URLs
- `status` controlled state: pending, published, resolved, closed, removed
- `expires_at` timestamp, bounded by a maximum listing lifetime
- `created_at`, `updated_at`, `reviewed_at`, `reviewed_by` database-owned metadata

### `find_contact_requests`
- `id`, `listing_id`, `requester_id`, `owner_id`
- `message` short optional message
- `status`: pending, accepted, declined, cancelled, closed
- `created_at`, `updated_at`
- Unique pending request per requester/listing; server derives requester and owner from the listing, never trusts client-supplied owner IDs.

### `find_listing_reports`
- `id`, `listing_id`, `reporter_id`, `category`, `details`
- `status`: open, reviewing, actioned, dismissed
- `created_at`, `reviewed_at`, `reviewed_by`
- Reporter identity and report details visible only to the reporter and authorized moderators.

## Authorization and moderation requirements

- Enable RLS on every new exposed table before granting Data API access.
- Public listing reads are restricted to `status='published'` and `expires_at > now()`; owner can read their own listings in every state.
- Insert derives `owner_id` from `auth.uid()`; clients cannot set moderation state, reviewer, timestamps, or another owner's ID.
- Update is owner-scoped with both `USING` and `WITH CHECK`; owner may edit content or close their own listing, but cannot self-publish, alter moderation metadata, or extend expiry beyond the configured maximum.
- Moderation is restricted to the dedicated ICHU FIND moderator registry in the private schema. Community moderator membership does not grant ICHU FIND authority. Never trust client metadata or user-editable profile metadata for moderator status.
- Contact requests are visible only to requester and listing owner. No direct phone number, email, or precise location is exposed.
- Reports are visible only to reporter and authorized moderators. Review fields are database-owned.
- Validate listing/media references server-side; enforce rate limits and anti-spam limits for listings, contact requests, and reports.
- Use a transaction or narrow database operation for state transitions; do not rely on client-only checks.

## Media and privacy

- Store optional photos in a dedicated private bucket with size/type limits and authorization tied to listing ownership and published visibility.
- Strip image metadata where feasible; do not publish GPS EXIF.
- Do not request location permission for the first release. Broad area entry is optional.
- Provide block/report controls and a clear warning not to post valuables, identity documents, passwords, OTPs, exact addresses, or personal phone numbers.

## Expiry and abuse handling

- Expired listings disappear from public results even if cleanup has not run.
- A scheduled cleanup may later delete or archive expired media, but public visibility must not depend on that job.
- Add rate limits, duplicate detection, report thresholds, and moderator audit events before opening the board widely.
- Do not claim automated content moderation unless an actual moderation service is implemented and tested.

## Acceptance tests

- A signed-in user can create a listing; unauthenticated creation fails.
- A user cannot set another user's owner ID or force published status.
- A member can browse only published, non-expired listings.
- An owner can edit/close only their own listing; edits to public content return to pending review.
- Contact requests never reveal phone number or exact location and cannot be read by unrelated users.
- A reporter cannot alter review status or reviewer metadata.
- A moderator can review only listings/reports in their authorized scope.
- Expired, pending, removed and closed listings are absent from public browse results.
- Photos cannot be fetched by unauthorized users and image GPS metadata is not exposed.
- Existing private chats, groups, status, calls and community flows continue to pass regression tests.

## Implementation sequence

1. Review this contract and confirm the exact moderator model.
2. Design SQL constraints, indexes, grants and RLS policies; run two-user/two-community adversarial tests in an isolated test project first.
3. Implement the backend contract without touching existing community RLS policies.
4. Add the ICHU FIND UI and first-use guide in Malayalam, English, Arabic, Hindi and Urdu.
5. Run CI plus Android Chrome / installed-PWA regression tests.
6. Only then propose a production migration and deployment for explicit review.
