# ICHU LIVE — Safety Controls API Contract

**Status:** Proposed logical contract only — no endpoints, tables, RPCs, or Edge Functions are implemented.
**Date:** 2026-12-22
**Branch:** `feature/ichu-live-foundation`
**Scope:** Report, block, mute, unblock, unmute, appeal, and private safety settings for the text-only World Feed.

## 1. Non-negotiable rules

- Every operation requires a valid Supabase Auth session. Derive the actor only from the verified access token; ignore client-supplied actor, reporter, reviewer, or role identifiers.
- Never expose service-role credentials in browser code.
- A report is a review request, not proof and not an automatic takedown.
- Block and mute are private, reversible controls belonging to the acting user. Do not notify the affected user or reveal who applied the control.
- A block/mute affects the acting user's feed only; it does not delete the post or change global moderation state.
- Appeals are private to the appellant and authorized reviewers. Never expose internal notes, reporter identities, or other users' cases.
- Do not return success until the server confirms the durable change. On timeout, the client must show an unconfirmed state and allow safe retry.
- Do not expose hidden/removed content through feed pages, counts, search, cursors, or realtime payloads.
- No precise location, phone number, email address, private-chat identifier, or device identifier is accepted in payloads.

## 2. Logical operations (not deployed URLs)

| Operation | Logical route | Authentication | Result |
|---|---|---|---|
| Submit report | `POST /live/v1/reports` | Required | Private receipt; no moderation promise |
| Block user | `PUT /live/v1/me/blocks/{target_user_id}` | Required | Own block state |
| Unblock user | `DELETE /live/v1/me/blocks/{target_user_id}` | Required | Own block state removed |
| Mute user | `PUT /live/v1/me/mutes/{target_user_id}` | Required | Own mute state |
| Unmute user | `DELETE /live/v1/me/mutes/{target_user_id}` | Required | Own mute state removed |
| List blocked users | `GET /live/v1/me/blocks` | Required | Only caller's blocked-user list |
| List muted users | `GET /live/v1/me/mutes` | Required | Only caller's muted-user list |
| Submit appeal | `POST /live/v1/appeals` | Required | Private appeal receipt |
| View own appeals | `GET /live/v1/me/appeals` | Required | Only caller's appeal records and public-safe status |

These route names are illustrative contracts, not working endpoints or promises about a final REST implementation.

## 3. Request validation

### Report
- Required: target LIVE post identifier and one allow-listed reason: `spam`, `harassment`, `hate`, `sexual_content`, `violence`, `misinformation`, `impersonation`, `other`.
- Optional explanation: plain text, maximum 500 characters after normalization.
- The server verifies the target exists and is eligible for reporting; it derives reporter identity from the session.
- Apply rate limits and duplicate/cooldown handling. Do not punish a reporter solely because a report is dismissed.

### Block and mute
- Target must be a different valid account; reject self-targeting and malformed identifiers.
- Make repeated PUT/DELETE requests idempotent.
- Keep block and mute as distinct records and controls. A block may imply hiding feed content but must not silently create a moderation report or platform sanction.
- A blocked/muted user's posts are filtered for the acting user before pagination and counts are calculated.
- Do not reveal the acting user's identity or relationship state to the target account.
- Settings responses must be scoped to the authenticated caller only.

### Appeal
- Required: the appellant's own moderation case identifier and a bounded explanation (maximum 2,000 characters).
- Accept only appealable outcomes and enforce one active appeal per case unless a reviewer explicitly reopens it.
- The server derives appellant identity and verifies case ownership. The client cannot choose the reviewer or set appeal outcome.
- Route appeals to an authorized reviewer; where feasible, avoid assigning the original decision-maker as the sole appeal reviewer.
- Keep appeal status user-safe: received, under_review, upheld, changed, or dismissed. Do not expose internal reviewer notes.

## 4. Response and error contract

Use a stable envelope with a request/correlation identifier, a machine-readable code, and a localized client message key. Never include SQL text, stack traces, secret values, internal report data, or reviewer notes.

| Condition | Code | Client behavior |
|---|---|---|
| Invalid or expired session | `AUTH_REQUIRED` | Ask user to sign in again |
| Invalid target or payload | `INVALID_REQUEST` | Explain what needs correction |
| Target unavailable or not visible | `NOT_AVAILABLE` | Avoid confirming hidden account/content details |
| Rate limit reached | `RATE_LIMITED` | Show wait/retry guidance |
| Duplicate report | `ALREADY_REPORTED` | Show safe receipt/duplicate state |
| Not appealable or not owned | `APPEAL_NOT_AVAILABLE` | Do not reveal another user's case |
| Temporary service/network failure | `TEMPORARY_FAILURE` | State that action is not confirmed; allow retry |
| Unexpected server failure | `INTERNAL_ERROR` | Generic message and correlation ID only |

## 5. Data isolation and database policy intent

Conceptual records (names subject to schema review):
- `live_user_blocks(blocker_id, blocked_user_id, created_at)`, unique pair; caller may manage only rows where blocker_id equals auth.uid().
- `live_user_mutes(muter_id, muted_user_id, created_at)`, unique pair; caller may manage only rows where muter_id equals auth.uid().
- `live_post_reports(...)`: caller may create as self and read only their own safe receipt; moderation queue is restricted to authorized reviewers.
- `live_appeals(...)`: appellant may create and read their own safe status; reviewer fields and internal notes are not client-writable or broadly readable.
- `live_moderation_audit(...)`: append-only and server-managed; no client INSERT/UPDATE/DELETE or general client SELECT.

RLS is not a substitute for SQL grants. Explicitly test table and column privileges, default privileges, exposed schemas, RPC execution grants, and every permissive policy together. Never trust editable profile metadata for moderator authorization. Prefer narrow server-side operations for moderation and appeal decisions.

## 6. Feed filtering and privacy tests

- Apply block/mute filtering before LIMIT/cursor calculation. Verify there are no count, cursor, search, or realtime side channels revealing filtered content.
- User A's block/mute lists and appeal records are not readable by User B, anon, moderators without a documented need, or the blocked/muted target.
- A cannot create a block/mute row on behalf of B, change its owner, or delete B's row.
- A cannot submit an appeal for B's case or change appeal status/reviewer fields.
- A cannot view report details, reporter identity, moderation queue, audit log, or reviewer notes.
- Repeated requests do not create duplicate block/mute/report/appeal records or inconsistent client states.
- A block/mute does not delete a global post, notify the target, or automatically create a report.
- A report does not automatically hide a post or sanction an author.
- Failed or timed-out writes never show a success message without server confirmation.
- Test with two ordinary accounts, anon, one moderator, and separate Android sessions on an isolated database only.

## 7. Release gates

1. Confirm canonical migration source, Supabase CLI version, deployment owner, and approval workflow.
2. Provision an isolated test database only after explicit cost/creation approval; do not create one automatically.
3. Implement migrations and server-side operations only in the isolated environment.
4. Run pgTAP plus separate JWT/PostgREST positive and negative tests, including all grants and column restrictions.
5. Verify existing private chats, Community, push behavior, and five-language app regression tests remain unchanged.
6. Complete Android Chrome/PWA tests, including Arabic/Urdu RTL, accessibility, offline retry, and double-tap/idempotency.
7. Obtain explicit production approval and a backup/rollback plan before any production change.

## 8. Explicit non-actions

- No SQL, migration, RLS policy, grant, function, trigger, Edge Function, Auth setting, secret, or production data has been changed by this contract.
- No endpoint described above is deployed or working.
- No UI control is connected to these operations.
- No Supabase project/branch/database is created here.
- Existing chat and Community features remain out of scope for this API.
- The `clever-task` Edge Function must remain untouched.
