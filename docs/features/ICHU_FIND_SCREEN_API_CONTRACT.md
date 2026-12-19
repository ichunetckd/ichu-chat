# ICHU FIND — Screen-to-API contract

Status: DESIGN ONLY. No client code, database objects, RPCs, or Edge Functions are created by this document.
Branch: development/super-app-foundation.

This contract translates the approved member workflow into screen responsibilities and a small server API. It is subordinate to the RLS/Storage/RPC security contract and schema review draft. If field names or status values differ, reconcile the documents before implementation; do not silently deploy this draft.

## 1. API-wide rules

- All member endpoints require a valid Supabase session; browsing is signed-in-only in the current schema draft.
- Derive the current user from the verified session on the server. Never accept owner, requester, reporter, moderator, or actor identity as trusted client input.
- Validate input on the server, apply rate limits, and return only fields needed by the requesting screen.
- Use cursor pagination and bounded page sizes. Do not allow arbitrary unbounded listing/report queries.
- Public listing responses contain only approved listing fields. Never include email, phone, exact location, auth IDs, private contact messages, report data, moderation notes, or object storage URLs.
- Use generic not-found/denied responses where record existence is private.
- All state changes are atomic and audited where required. A client must not set a status directly.
- Do not report success until the server confirms it. Show recoverable errors and preserve unsent form text locally only for the current session where practical.
- No endpoint may change existing clever-task, chat tables, Community policies, or push behavior.
- No service-role key or privileged credential may be shipped to the browser/PWA.

## 2. Common response shape

Successful read/action responses use a stable envelope:
- data: requested public/member-scoped object or list.
- page: optional cursor and has_more for paginated lists.
- request_id: opaque support/debug reference.

Errors use:
- code: stable machine-readable code, such as VALIDATION_ERROR, NOT_FOUND, RATE_LIMITED, AUTH_REQUIRED, or TEMPORARY_UNAVAILABLE.
- message: safe localized-ready text key or generic message.
- request_id: opaque reference.

Do not return SQL errors, stack traces, JWT details, private IDs, moderator identity, or storage internals.

## 3. Member screens and required data

### A. FIND home / browse

Screen sections:
- Lost and Found tabs.
- Search field.
- Category, broad-area, and approximate-date filters.
- Listing cards and pagination.
- Empty, loading, offline, and retry states.

Read operation: list_public_listings
- Inputs: listing_type (lost or found), optional search text, optional category, optional broad area, optional approximate date range, bounded page size, opaque cursor.
- Server behavior: return only published, unexpired, approved public fields; apply filters and safe search; do not expose pending/rejected/closed records or private fields.
- Card fields: opaque listing reference, listing type, category label, title, short description excerpt, broad area label, approximate date label, approved thumbnail availability flag, created/updated display date.
- No owner UUID, contact details, private media path, or moderator fields.

### B. Listing detail

Read operation: get_public_listing
- Input: opaque listing reference.
- Output: same approved public fields plus full description and safe display date.
- Include can_request_contact as a server-computed boolean only when the viewer is eligible; do not expose why another user's private request exists.
- Do not return exact location, contact details, storage path, report state, or moderation notes.

### C. Create listing form

Write operation: create_listing
- Inputs: listing_type, allowlisted category, title, description, optional broad area_label, optional approximate event_date, optional processed-media upload token/reference.
- Server derives owner identity, sets initial pending state and timestamps/expiry, validates content and rate limits.
- Response: member-visible listing summary and actual pending state.
- Reject client-supplied status, owner ID, reviewer ID, created/updated timestamps, expiry, or public media URL.

### D. Edit own listing

Write operation: update_own_listing (proposed addition; must be reconciled with the approved RPC list before implementation)
- Inputs: listing reference and editable content fields only.
- Server confirms ownership and permitted current state.
- If a published notice is edited, atomically hide it from public browse and return it to pending for review.
- Response includes the new server-confirmed status.
- No client-supplied moderation or ownership fields.

### E. My listings

Read operation: list_my_listings
- Inputs: optional status filter, bounded page size, cursor.
- Server derives owner identity from session.
- Output: only the signed-in member's listings, including their own status, safe review reason if any, and permitted owner controls.
- Never expose reviewer identity, internal moderation notes, or other members' listings.

### F. Contact request

Write operation: create_contact_request
- Inputs: listing reference and optional short message.
- Server derives requester and listing owner; require published/unexpired listing; reject self-contact, blocked relationships, duplicate pending request, and rate-limit violations.
- Output: request summary with opaque request reference, safe listing title, and server-confirmed pending status.

Read operation: list_my_contact_requests
- Inputs: optional inbox/outbox view, status filter, bounded page size, cursor.
- Server derives participant identity and returns only requests where the member is requester or listing owner.
- Owner view must not reveal reporter data or private account details; requester view must not expose owner's phone/email.

Write operation: transition_contact_request
- Inputs: request reference and one allowed intent: cancel, accept, decline, or close.
- Server checks the actor's participant role and current state; performs an atomic transition.
- No arbitrary status string or participant IDs accepted.
- Response returns the new state and only the participant-scoped details needed by the screen.

Accepted contact handoff:
- The initial version should create/open an existing private ICHU CHAT conversation only if a separately reviewed, secure integration is available.
- Do not invent a chat ID or use a privileged client shortcut. If integration is not ready, show accepted state and a safe in-app next-step explanation without exposing phone/email.

### G. Report listing

Write operation: create_listing_report
- Inputs: listing reference, allowlisted reason, optional bounded details.
- Server derives reporter identity; reject self-report and duplicate open report; rate-limit.
- Output: opaque report reference and safe submitted confirmation.
- Do not return reporter identity to listing owner or expose reports in browse/detail APIs.

### H. Block member

Block/unblock behavior is a dependency on a separately reviewed account-safety contract.
- The UI must not claim a block is active until a server-confirmed block operation exists.
- Contact-request creation must enforce the authoritative block relationship server-side.
- Do not implement a local-only block toggle as if it were security enforcement.

## 4. Moderator screens and API

Moderator screens are not exposed in ordinary member navigation. Server authorization must check the dedicated active ICHU FIND moderator registry on every protected request.

### A. Review queue

Operation: moderator_list_review_queue (proposed endpoint)
- Inputs: queue type (listings or reports), bounded page size, opaque cursor.
- Server verifies active moderator and returns minimum necessary review data.
- Exclude the moderator's own listing/report.
- No direct client read of private moderator registry, audit table, or report table.

### B. Review listing

Operation: moderator_review_listing
- Inputs: listing reference, action (approve, reject, request_changes, hide, or restore only if policy permits), required reason.
- Server verifies active moderator, validates current state, applies atomic transition, appends audit event.
- Return new state and safe reason only.

### C. Review report

Operation: moderator_review_report
- Inputs: report reference, action (actioned or dismissed), required reason.
- Server verifies active moderator, applies atomic transition, appends audit event.
- Do not expose reporter identity to the listing owner.

### D. Moderator administration

admin_manage_moderator is admin-only. It is not part of the moderator UI and must never be callable by an ordinary moderator or client claiming an admin role.

## 5. Media contract

The current design proposes a private bucket ichu-find-media; it does not exist yet.

If a genuinely free, secure image-processing path is verified:
1. Client requests a scoped upload authorization for its own eligible listing.
2. Server validates ownership and returns a short-lived, narrowly scoped upload path/token.
3. Image is content-sniffed, decoded/re-encoded, resized, and EXIF/GPS metadata stripped before public use.
4. Only the processed private object reference is attached to the listing.
5. Public listing APIs provide a server-controlled thumbnail delivery mechanism only after publication.

If safe processing cannot be delivered within the free-only constraint, disable media upload in v1. Do not expose a public bucket or direct object paths.

## 6. Status and field reconciliation required

Before implementation, align the following across schema draft, RLS contract, workflow, and API:

- Listing status vocabulary currently differs between member wording (needs changes) and schema values (pending, published, resolved, closed, removed). Decide whether needs_changes is a stored status or a presentation label.
- Report statuses currently use open, reviewing, actioned, dismissed; member UI must map these to safe display labels.
- Contact request schema currently has pending, accepted, declined, cancelled, closed; workflow also mentions expired. Decide whether expiry is computed from timestamps or stored as a status.
- Schema draft does not yet define event_date, block relationships, processed-media upload tokens, review reason visibility, or a formal cursor contract.
- The proposed update_own_listing, list_public_listings, get_public_listing, list_my_listings, list_my_contact_requests, moderator_list_review_queue, and media authorization operations need explicit approval and a finalized endpoint inventory.
- Decide whether listing browse requires authentication. The current schema draft assumes signed-in members only.

Do not resolve these differences by running a migration or changing production objects.

## 7. Minimum screen-level acceptance tests

- Browse/detail never returns private fields, even if a client requests select=*.
- Search cannot enumerate pending, rejected, removed, closed, or expired listings.
- Member A cannot read or edit member B's private listing data.
- My Listings is derived from the authenticated identity, not a supplied owner ID.
- Contact inbox/outbox returns only requests involving the authenticated member.
- Forged requester, owner, reporter, reviewer, actor, or moderator IDs are ignored/rejected.
- Contact state transitions reject invalid order and concurrent conflicting transitions.
- A block is enforced server-side before any new contact request is created.
- Moderator queue rejects ordinary users, Community-only moderators, and revoked moderators.
- Moderators cannot review their own content.
- Reports and audit data never leak to listing owners or unrelated members.
- If media processing is unavailable, no upload control is shown and the screen explains that photo support is not yet available.
- Offline and server-error states never display a false success message.
- Existing ICHU CHAT modules remain unchanged.

## 8. Implementation status

This document is an API and UI data contract proposal only. No endpoints, tables, buckets, policies, RPCs, UI, or migrations have been created or deployed. The free-only requirement remains in force. Production work requires a separate explicit approval after a safe, no-cost test environment and all security decisions are verified.


## 9. Canonical v1 contract override

This section supersedes conflicting status/field/operation wording above.
Canonical objects: `public.find_listings`, `public.find_contact_requests`,
`public.find_listing_reports`, `private.ichu_find_moderators`, and
`private.ichu_find_moderation_audit`.

Stored states: listing = `pending`, `published`, `resolved`, `closed`,
`removed`; contact request = `pending`, `accepted`, `declined`,
`cancelled`, `closed`; report = `open`, `reviewing`, `actioned`,
`dismissed`. “Needs changes” is a UI label for pending plus safe
`owner_review_note`; “Rejected” maps to removed plus a safe owner-visible
note. Contact expiry is computed from server-managed `expires_at`, never an
expired stored status. Listing fields include optional `event_date date` and
nullable `owner_review_note text`; contact requests include
`expires_at timestamptz`.

Browse is authenticated-member-only (“public” means signed-in ICHU members).
Only the dedicated private ICHU FIND moderator registry authorizes moderators;
Community moderator membership grants no FIND authority.

Canonical write operations: `create_listing`, `update_own_listing`,
`create_contact_request`, `transition_contact_request`,
`create_listing_report`, `moderator_review_listing`,
`moderator_review_report`, `admin_manage_moderator`. Read operations are
RLS-protected queries or narrowly scoped read endpoints, not automatically
RPCs. Media upload is deferred unless secure processing and EXIF removal can
be verified within the free-only constraint. This remains a proposal only.
