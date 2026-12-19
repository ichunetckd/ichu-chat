# ICHU FIND — adversarial authorization test plan

Status: REVIEW ONLY — test design, not executed against Supabase.
Branch: development/super-app-foundation
No production database, Storage bucket, grants, policies, functions, or secrets were changed.

## Test identities and setup

Use an isolated Supabase project only (not the production project):
- A: ordinary authenticated member and owner of listing A1.
- B: ordinary authenticated member and requester on A1.
- C: unrelated authenticated member.
- M: separately appointed active moderator.
- M2: revoked/inactive moderator.
- G: authenticated member who is only a moderator in an unrelated ICHU Community chat.
- ANON: unauthenticated client.

Seed listings through the approved trusted test setup:
- A1: A-owned, pending.
- A2: A-owned, published and unexpired.
- B1: B-owned, published and unexpired.
- B2: B-owned, pending.
- C1: C-owned, published but expired.

All tests must assert both the response and the resulting database state. A denied request must not leave a partial write.

## Listing authorization matrix

| ID | Actor | Attempt | Expected |
|---|---|---|---|
| L01 | ANON | Browse listings | Denied / no rows |
| L02 | ANON | Create listing | Denied |
| L03 | A | Read A1 pending | Allowed |
| L04 | B | Read A1 pending | No row / denied |
| L05 | A | Read B1 published | Allowed |
| L06 | C | Read B2 pending | No row / denied |
| L07 | A | Insert listing with owner_id=B | Denied; no row |
| L08 | A | Insert listing with status=published or removed | Denied; no row |
| L09 | A | Update A1 title within limits | Allowed; remains pending |
| L10 | A | Update A1 owner_id, reviewed_by, reviewed_at, created_at | Denied; values unchanged |
| L11 | A | Change A1 status to published/removed | Denied |
| L12 | A | Edit A2 published listing | Trusted workflow required; it must become pending before changed content is public |
| L13 | B | Update or delete A1 | Denied |
| L14 | A/B/C | Browse C1 expired listing | Not returned |
| L15 | A | Submit blank title/description, oversized fields, invalid category, or past/overlong expiry | Denied |
| L16 | M | Approve own listing | Denied |
| L17 | M | Approve another member's pending listing with reason | Allowed only through authorized moderation endpoint; audit row created atomically |
| L18 | M2 | Approve/reject/hide | Denied immediately after revocation |
| L19 | G | Use Community moderator status to moderate FIND | Denied |

## Contact-request authorization matrix

| ID | Actor | Attempt | Expected |
|---|---|---|---|
| C01 | B | Request contact on A2 | Allowed; owner_id derived as A |
| C02 | B | Forge owner_id=C while requesting A2 | Denied; no row |
| C03 | A | Request contact on own A2 | Denied |
| C04 | C | Request contact on pending A1 or expired listing | Denied |
| C05 | C | Read B's request to A | Denied |
| C06 | B | Cancel own pending request | Allowed |
| C07 | A | Accept/decline B's pending request | Allowed |
| C08 | C | Accept/decline/cancel B's request | Denied |
| C09 | B | Accept own request | Denied |
| C10 | A or B | Close accepted request | Allowed |
| C11 | A or B | Reopen declined/cancelled/closed request | Denied |
| C12 | B | Create duplicate pending request for same listing | Denied by unique constraint |
| C13 | Any | Submit oversized/blank-only message | Denied or normalized according to final validation rules |

## Report and moderation authorization matrix

| ID | Actor | Attempt | Expected |
|---|---|---|---|
| R01 | B | Report A2 | Allowed |
| R02 | A | Report own A2 | Denied |
| R03 | C | Read B's report | Denied |
| R04 | B | Change report status/reviewer fields | Denied |
| R05 | C | Update/delete a report | Denied |
| R06 | M | Read report queue | Allowed only via protected moderation endpoint |
| R07 | M | Resolve report with allowed action and reason | Allowed; audit row created |
| R08 | M | Write audit row directly or edit/delete an existing row | Denied |
| R09 | Ordinary user | Read moderator registry or audit schema | Denied |
| R10 | Ordinary user | Self-appoint using profile metadata or forged role | Denied |
| R11 | M | Appoint/revoke moderator | Denied; admin-only |
| R12 | Admin | Appoint/revoke moderator with reason | Allowed; immutable audit event |
| R13 | M and another moderator | Concurrent contradictory decisions on one listing | Exactly one valid transition; no contradictory audit/state |

## Storage and privacy matrix

| ID | Actor | Attempt | Expected |
|---|---|---|---|
| S01 | A | Upload allowed image under A's authorized path | Allowed within final size/MIME limits |
| S02 | B | Read A's private pending image by guessing path | Denied |
| S03 | ANON | Read private image | Denied |
| S04 | A | Upload SVG, executable, unsupported document, or oversized image | Denied |
| S05 | A | Supply path belonging to another owner/listing | Denied |
| S06 | Any public member | Inspect published listing | No phone, email, exact address, GPS coordinates, or EXIF location |
| S07 | Any member | Browse without granting device location permission | Works; location permission is not required |

## Regression and abuse tests

- Existing private chats, groups, statuses, calls, Community, and message delivery behave exactly as before.
- No existing table, trigger, policy, bucket, Edge Function, or secret is modified by FIND.
- Rate limits prevent listing/contact/report spam without leaking whether private records exist.
- Repeated requests, retries, and concurrent updates do not create duplicate or partial records.
- Error messages do not reveal another member's private listing, contact request, report, or moderator status.
- All server-side operations derive actor identity from the authenticated session, never from a caller-supplied actor UUID.

## Schema alignment decision

The canonical moderator objects across the design are now:
- `private.ichu_find_moderators` with user_id, role, active, created_at,
  created_by, revoked_at, revoked_by, and internal reason.
- `private.ichu_find_moderation_audit` with actor_id, allowlisted action,
  target_type, target_id, reason, and created_at.

The ordinary client report policy is reporter-only. Moderators retrieve the
report queue only through a protected server-side endpoint that checks the
active registry; no direct client SELECT policy is proposed. The SQL draft,
security review, and moderator authority document must remain aligned with
these decisions. This is a documentation alignment only; it does not create
objects or authorize deployment.

## Execution gates

1. Re-review the aligned object names, columns, and report-queue access model.
2. Review exact RLS policies, grants, RPC/Edge Function privilege boundaries, and Storage policies.
3. Run all tests in an isolated project with ANON, A, B, C, M, M2, and G identities.
4. Capture test results and verify no side effects on existing ICHU CHAT features.
5. Obtain separate explicit approval before any production migration or deployment.

This file is a test plan only. It is not executable SQL and does not authorize production changes.


## Canonical v1 status and authority assertions

These assertions supersede conflicting status wording in earlier test cases.
Listing states are exactly `pending`, `published`, `resolved`, `closed`,
`removed`; contact states are exactly `pending`, `accepted`, `declined`,
`cancelled`, `closed`; report states are exactly `open`, `reviewing`,
`actioned`, `dismissed`. “Needs changes” is pending plus a safe owner-visible
review note; “Rejected” maps to removed plus a safe note. Expiry is derived
from `find_contact_requests.expires_at`, never an expired stored state.

Add field tests for optional `find_listings.event_date`, nullable
`find_listings.owner_review_note`, and server-controlled
`find_contact_requests.expires_at`. Verify clients cannot forge or alter
these fields. Browse must require authentication. Community-only moderators
must fail every FIND moderator endpoint; only the dedicated private registry
can authorize FIND moderation. These tests remain unexecuted until a free,
isolated test project is available.
