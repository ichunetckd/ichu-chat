# ICHU LIVE — World Feed API Contract

**Status:** Proposed interface contract only — no endpoint, Edge Function, table, or migration is implemented.
**Date:** 2026-12-22
**Branch:** `feature/ichu-live-foundation`
**Depends on:** `ICHU_LIVE_WORLD_FEED_DATA_DESIGN.md`

## 1. Scope and non-goals

This contract defines the first text-only World Feed API: list published posts, create a post, delete one's own post, submit a report, and allow an authorized moderator to review reports and apply moderation decisions.

It does not define or enable reactions, comments, direct messages, Nearby, precise location, media uploads, live audio/video, events, or people search. Those require separate contracts and threat/cost reviews.

All routes below are logical operations. They are not deployed URLs or working endpoints.

## 2. Global rules

- Require a valid Supabase Auth session for every operation, including feed reads in v1.
- Derive the actor exclusively from the verified access token. Never accept `author_id`, `reporter_id`, `reviewer_id`, or moderator role from a client request.
- Use HTTPS only. Never expose service-role credentials to the browser.
- Apply server-side request size limits, input validation, rate limits, and abuse monitoring.
- Return only published posts in feed responses. Hidden/removed records must not be exposed by list, search, count, or realtime channels.
- Do not accept coordinates, device location, phone numbers, email addresses, or chat identifiers in feed payloads.
- Use UTC ISO-8601 timestamps in responses.
- Treat moderation as a trusted server-side operation with an append-only audit record. Automated classifiers may prioritize review but must not be the only basis for consequential enforcement.
- Do not enable realtime until its authorization and event-payload leakage have been independently tested.

## 3. Logical operations

### 3.1 List World Feed

**Operation:** `GET /live/v1/posts`

Authentication: required.

Query parameters:
- `limit`: optional integer, default 20, minimum 1, maximum 50.
- `cursor`: optional opaque cursor returned by the previous page.
- `language`: optional supported language code; filter only, never an authorization boundary.
- `country`: optional ISO 3166-1 alpha-2 code explicitly selected by the user; filter only, never inferred from device location.

Ordering: descending by `created_at`, then descending by `id`. Cursor must encode both values and be integrity-protected or server-validated. Do not use offset pagination.

Success: `200`
```json
{
  "items": [
    {
      "id": "uuid",
      "author": { "id": "uuid", "display_name": "string", "avatar_url": null },
      "body": "string",
      "language_code": "ml",
      "country_code": "IN",
      "created_at": "2026-12-22T10:00:00Z"
    }
  ],
  "next_cursor": "opaque-string-or-null"
}
```

The response must not include author email/phone, internal moderation status, reports, reviewer data, private metadata, or exact location. Return only fields needed by the UI.

### 3.2 Create a post

**Operation:** `POST /live/v1/posts`

Authentication: required.

Request:
```json
{
  "body": "string",
  "language_code": "ml",
  "country_code": "IN"
}
```

Rules:
- `body` is required, trimmed, non-empty, plain text only, maximum 2,000 Unicode characters.
- Reject HTML/script payloads and normalize control characters. Render user text as text, never as trusted HTML.
- `language_code` and `country_code` are optional allow-listed values.
- Server sets author identity, timestamps, initial visibility, and moderation state.
- Initial publication policy must be explicitly chosen before implementation: either publish immediately with post-publication detection/rapid reporting, or hold new posts for review. Do not silently mix policies.
- Enforce per-user and per-IP/device abuse limits server-side. Return a retry hint without revealing internal thresholds.

Success: `201` with the created public representation, only if the post is eligible for publication. If review is required, return a neutral accepted response that does not reveal internal classifier signals.

### 3.3 Delete own post

**Operation:** `DELETE /live/v1/posts/{post_id}`

Authentication: required.

Rules:
- The authenticated author may delete their own post.
- Moderator removal is a separate audited moderation operation.
- Deletion must not permit changing the author, creation timestamp, or another user's record.
- Decide and document soft-delete/retention semantics before implementation; deleted content must not remain in public feed responses.

Success: `204`. Unknown and unauthorized IDs should not disclose whether another user's post exists; use a consistent not-found response.

### 3.4 Submit a report

**Operation:** `POST /live/v1/posts/{post_id}/reports`

Authentication: required.

Request:
```json
{
  "reason_code": "spam",
  "details": "Optional short explanation"
}
```

Allowed reason codes (initial proposal): `spam`, `harassment`, `hate`, `sexual_content`, `violence`, `misinformation`, `other`.

Rules:
- Reporter identity comes only from the verified session.
- Details are optional, plain text, and limited to 500 characters.
- The target must be an existing post visible to the reporter.
- Prevent repeated duplicate reports with a documented deduplication/cooldown strategy; do not expose other reporters or report counts publicly.
- A report creates a review item; it does not automatically establish a violation or punish the author.

Success: `202` with a generic acknowledgement and opaque receipt ID. Never return the report queue or internal review state to ordinary users.

### 3.5 Moderator report queue

**Operation:** `GET /live/v1/moderation/reports?status=open&cursor=...`

Authentication: required plus server-verified LIVE moderator permission.

Rules:
- Moderator role must come from a protected server-controlled roster, not user-editable profile metadata or JWT custom claims that users can set themselves.
- Return only fields necessary for review. Reporter identity and report details are restricted to authorized moderators.
- Log access to the moderation queue.
- Use stable cursor pagination and bounded page size.

Success: `200`. Non-moderators receive `403` without any queue data.

### 3.6 Moderator decision

**Operation:** `POST /live/v1/moderation/posts/{post_id}/decision`

Authentication: required plus server-verified LIVE moderator permission.

Request:
```json
{
  "decision": "keep",
  "reason_code": "no_violation",
  "note": "Optional internal note"
}
```

Allowed decisions: `keep`, `hide`, `remove`. Reason codes must be a server-maintained allow-list. Internal notes are bounded and never returned to ordinary users.

Rules:
- Every decision writes an append-only audit event containing actor, target, action, reason, timestamp, and prior/new state.
- Moderators cannot appoint other moderators through this route.
- Apply least-privilege scope and require a second-person review for account-level sanctions or other high-impact actions.
- Provide an appeal/re-review path before adding permanent account penalties.
- Make requests idempotent or reject duplicate decision submissions safely.

Success: `200` with the resulting public visibility state only. Do not return internal notes or other reports.

## 4. Error contract

Use a consistent JSON error envelope:
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The post text is invalid.",
    "request_id": "opaque-id"
  }
}
```

Proposed status mapping:
- `400`: malformed request or invalid cursor.
- `401`: missing, expired, or invalid session.
- `403`: authenticated but not authorized for a privileged action.
- `404`: missing or deliberately undisclosed resource.
- `409`: conflicting state or duplicate operation.
- `413`: request body too large.
- `422`: field validation failure.
- `429`: rate limit exceeded; include a safe `Retry-After` value.
- `500`: generic server error with request ID; never expose SQL, stack traces, secrets, or internal policy details.

## 5. Security and privacy acceptance tests

Before any endpoint is implemented, tests must prove:

1. No session can read or write LIVE data without authentication in v1.
2. User A cannot create, delete, or report as User B.
3. User A cannot change author, status, visibility, timestamps, reviewer, or moderation fields.
4. A hidden/removed post never appears in feed pages, counts, search, or future realtime payloads.
5. Ordinary users cannot enumerate reports, moderators, audit events, internal notes, or reporter identities.
6. A non-moderator cannot read the queue or submit moderation decisions.
7. A user cannot grant themselves moderator status through profile fields, metadata, request parameters, or client-side code.
8. Cursor tampering, replay, concurrent inserts, and deleted rows do not cause duplicates or skipped visible records beyond documented cursor semantics.
9. Rate limits apply across multiple sessions/devices and cannot be bypassed by changing a client-supplied identifier.
10. Logs redact tokens, secrets, report details not needed for diagnostics, and personal contact information.
11. Country/language filters never reveal or infer a user's current physical location.
12. All five UI locales handle loading, empty, error, retry, report acknowledgement, and moderation states without leaking internal state.

## 6. Operational decisions required before implementation

- Choose immediate publication versus review-before-publication.
- Define retention and deletion semantics for posts, reports, and audit events.
- Define moderator appointment, revocation, training, and appeal ownership.
- Set initial rate-limit values from expected traffic and abuse testing.
- Decide whether a report receipt can be used to request an appeal/status update without exposing the moderation queue.
- Confirm the supported language/country allow-lists.
- Confirm Supabase API/Edge Function architecture and test-environment availability.

## 7. Release gate

This document is not implementation approval. No SQL, RLS, grants, secrets, Edge Functions, storage policies, production settings, or deployment may be changed on the basis of this contract alone.

Implementation may begin only after:
1. An isolated disposable Supabase test project/database is available.
2. The migration source-of-truth, CLI version, deployment identity, and approval workflow are documented.
3. The authorization matrix and publication/retention decisions are approved.
4. Positive and negative tests pass in the isolated environment.
5. A separate explicit production release approval is obtained.

Existing chat/community code must remain untouched by this World Feed implementation. The `clever-task` Edge Function is out of scope and must not be modified.
