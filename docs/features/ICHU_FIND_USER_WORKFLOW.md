# ICHU FIND — Member and Moderator User Workflow

Status: design specification only. This document does not implement UI, create database objects, or authorize production changes.

## 1. Product boundaries

ICHU FIND is a lost-and-found notice board inside ICHU CHAT. It helps members publish a limited, moderated notice and request contact with its owner. It is not a real-time tracking service, emergency service, police report system, marketplace, or guarantee of recovery.

- No payment, reward collection, or paid placement in the initial release.
- No GPS permission and no exact address or live location.
- Never display a member's phone number, email, private profile data, or exact meeting location on a public listing.
- No public direct messaging from a listing. Use a consent-based contact request.
- Keep existing Chats, Groups, Status, Calls, and Community behavior unchanged.

## 2. First-use guide

Before the first visit to ICHU FIND, show a short guide in the selected app language:

1. What it does: publish or search lost and found notices.
2. What is public: listing title, category, description, broad area, date, and approved image.
3. What stays private: account identifiers and contact details; contact is mediated through an in-app request.
4. Safety: do not post passwords, OTPs, financial details, identity-document numbers, exact home/work addresses, or images of sensitive documents.
5. Moderation: new notices may remain pending until reviewed; prohibited or unsafe content can be rejected or removed.
6. Cost: ICHU FIND has no user fee in its initial design; normal internet/data charges may apply.
7. Consent: images must be owned by the poster or shared with permission.

Actions: “Continue” acknowledges the guide; “Read again” remains available from Help. Do not block unrelated ICHU CHAT features if a member skips the guide.

## 3. Member journey: browse and search

1. Open ICHU FIND from the Super App area.
2. Show two clear tabs: “Lost” and “Found”, plus “My listings”.
3. Search by words and filter by category, broad area, and approximate date.
4. Listing cards show only approved public fields and a moderation-approved thumbnail.
5. Open a card to see the full approved description, broad area, status, and “Request contact”.
6. Show an empty state with a clear “Create a notice” action when no results match.
7. Show loading, offline, retry, and permission-denied states honestly; never show fabricated listings.

Search must not reveal hidden contact fields, private moderation notes, reporter identities, or exact location.

## 4. Member journey: create a lost or found notice

1. Choose “I lost something” or “I found something”.
2. Select a category from a controlled list; provide “Other” with moderation review.
3. Enter a short title and factual description. Prompt users not to disclose a unique secret identifier that could be used to falsely claim the item.
4. Choose a broad area manually (for example, locality or town); do not request GPS.
5. Add an approximate date, with “Not sure” available.
6. Optionally attach a photo. Explain that the photo will be reviewed before public display. Strip EXIF metadata, including GPS, before storage/display. Reject unsupported file types and oversized files.
7. Preview exactly what other members can see.
8. Confirm that the member owns or has permission to share the image and that the notice contains no sensitive personal information.
9. Submit. Show a real “Pending review” state, not “Published”.
10. After approval, show “Published”; after rejection, show a reason that is safe to disclose and an edit/resubmit route where appropriate.

Do not claim successful upload or publication until the server confirms it.

## 5. Contact request and safe handoff

Requester:
1. Select “Request contact”.
2. Choose a short reason/message from safe prompts or enter a limited-length message.
3. Confirm that no phone number, email, OTP, payment request, or exact address is included.
4. Submit once; prevent accidental duplicate requests and apply server-side rate limits.
5. See request state: pending, accepted, declined, cancelled, or expired.

Listing owner:
1. Receive an in-app notification when available; otherwise see the request in “My listings”.
2. Review the requester's limited profile information and message.
3. Accept or decline. No personal contact data is disclosed automatically.
4. If accepted, open a private in-app conversation or a narrowly scoped contact channel, subject to existing ICHU CHAT privacy controls.
5. Either member can block/report the other. Closing a contact request must not delete the listing or unrelated chat history.

Never promise that push notification delivery is guaranteed.

## 6. Listing owner controls

“My listings” groups notices by Pending, Published, Needs changes, Rejected, and Closed.

Allowed owner actions:
- Edit a pending notice.
- Request changes/resubmit a rejected notice when permitted.
- Mark a published notice as resolved.
- Close or withdraw a notice.
- Review contact requests.
- Report abuse received through a contact request.

A resolved or closed listing leaves public search but remains subject to the documented retention policy and authorized moderation/audit access. Do not hard-delete evidence needed for an active abuse review.

## 7. Report, block, and safety

Every listing and contact request has a visible “Report” action. Report reasons include scam/suspicious request, personal information, misleading content, harassment, unsafe image, duplicate, and other.

- Confirm submission and provide a report reference without exposing reporter identity.
- A reporter can view only their own report status at a safe summary level.
- Moderators see the review queue through a protected server-side route only; no client-side moderator flag or direct moderator-table read.
- A member can block another member; blocked users cannot initiate new contact requests to the blocker.
- Add prominent advice: meet only in a safe public place, bring a trusted person where appropriate, and do not pay fees or share OTPs/passwords to recover an item.
- For immediate danger or suspected crime, direct members to local emergency/police services; ICHU FIND is not an emergency response channel.

## 8. Moderator workflow

1. Moderator signs in through the approved server-verified moderator authority mechanism.
2. Review queue shows only the minimum data needed: listing/report, timestamps, reason, and review history.
3. Moderator may approve, reject with a reason, request edits, hide, or escalate.
4. Every action writes an append-only audit record with actor, action, target, timestamp, and reason.
5. Moderator access is least-privilege, revocable, and separate from chat/community moderator roles.
6. Admin-only actions (grant/revoke moderator authority and system configuration) remain separate.
7. Moderators must not browse private chats or unrelated user data.

No moderation action should depend on a user-editable profile field, client-side role, or a shared secret embedded in browser code.

## 9. UI states and accessibility

Required states: initial guide, loading, empty, search results, offline, retryable error, validation error, upload in progress, upload failed, pending review, published, needs changes, rejected, contact pending/accepted/declined/expired, resolved, closed, blocked, and report submitted.

- Support Malayalam, English, Arabic, Hindi, and Urdu; use proper RTL layout for Arabic/Urdu.
- All controls need accessible labels, keyboard focus, and screen-reader status announcements.
- Keep destructive actions behind confirmation.
- Do not rely on color alone for status.
- Preserve the app's existing navigation and small-screen Android/PWA layout.

## 10. Abuse controls and operational limits

Before release, define and test:
- Per-account and per-IP creation, image-upload, contact-request, and report rate limits.
- Maximum title, description, image size, and number of images.
- Duplicate/spam detection and moderator escalation.
- Image MIME/type verification, safe decoding/re-encoding, malware scanning where a genuinely free and maintainable option exists, and EXIF removal.
- Retention/deletion periods for listings, images, contact requests, and audit records.
- Data export/deletion implications and abuse-evidence exceptions.
- Server-side authorization on every read/write; never trust client-supplied owner IDs or moderator claims.

If a required security or image-processing capability cannot be implemented and maintained within the free-only constraint, defer image uploads or the affected feature rather than introducing a paid dependency or unsafe shortcut.

## 11. Release gates

Do not enable this feature for real members until all are true:

- Schema, RLS, Storage, and RPC contract reviewed together.
- A free isolated test environment exists; production must not be used as a test sandbox.
- Anonymous, member A/B/C, moderator, revoked moderator, and chat/community moderator access tests pass.
- Cross-user IDOR, storage-path traversal, private-field leakage, spam, report abuse, and contact-blocking tests pass.
- Image metadata is removed and files are safely processed.
- Malayalam/English/Arabic/Hindi/Urdu UI and RTL checks pass.
- Android Chrome and installed PWA manual regression passes.
- Privacy notice, retention policy, moderation guidance, and incident response are ready.
- No paid service or usage charge is introduced without separate explicit approval.

## 12. Current implementation status

This is a workflow specification only. The ICHU FIND design, security review, moderator authority, UI specification, schema draft, security test plan, and RLS/Storage/RPC contract are documentation on the development branch. No ICHU FIND production tables, buckets, policies, RPCs, or UI have been created or deployed.


## 13. Canonical v1 status and privacy mapping

This section supersedes any conflicting status wording above. Stored listing
states are `pending`, `published`, `resolved`, `closed`, and `removed`.
“Needs changes” is displayed to the owner while the stored state remains
pending and a safe `owner_review_note` is present. “Rejected” is displayed
for a removed listing with a safe owner-facing note. Contact request stored
states are `pending`, `accepted`, `declined`, `cancelled`, and `closed`;
expiry is computed from server-managed `expires_at`, not stored as “expired”.
Report states are `open`, `reviewing`, `actioned`, and `dismissed`.

Browse requires sign-in. “Public listing” means visible to authenticated
ICHU members only, never anonymous internet visitors. Only separately
appointed ICHU FIND moderators in the dedicated private registry can review
FIND content; Community moderator status grants no FIND authority.

V1 listing data includes optional approximate `event_date` and a safe,
owner-visible `owner_review_note`. Contact requests have server-managed
`expires_at`. Photo upload is omitted from v1 unless a secure, free image
processing and EXIF-removal path is verified; no public bucket or unsafe
unprocessed image path is allowed. No paid dependency may be introduced.
