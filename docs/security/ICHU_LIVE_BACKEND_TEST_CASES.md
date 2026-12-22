# ICHU LIVE — Backend Test Cases

**Status:** Executable-test design only. These cases have not been run against a database or API.
**Date:** 2026-12-22
**Branch:** `feature/ichu-live-foundation`
**Prerequisite:** Complete `ICHU_LIVE_DATABASE_PREFLIGHT_CHECKLIST.md` and provision an explicitly approved isolated test environment.

## Test conventions

- Use synthetic accounts A, B, moderator M, and an anonymous client. Add moderator M2 for appeal separation-of-duty cases.
- Use two unrelated test posts P-A and P-B, plus hidden/removed test posts and synthetic report/appeal records.
- Obtain JWTs only from the isolated test Auth project. Never put service-role keys in browser tests or commit secrets.
- Each case records: environment, build/migration SHA, actor, request, expected HTTP/API outcome, expected database state, and evidence.
- HTTP status examples below are illustrative; the final transport may use Edge Functions, RPC, or REST. Preserve the security invariant even if transport changes.
- A passing negative test must prove both that the unauthorized response is safe and that the database state did not change.

## A. Authentication and identity

| ID | Actor | Test | Expected result |
|---|---|---|---|
| AUTH-001 | anon | Read the LIVE feed under the selected sign-in-only v1 rule | Denied; no post metadata or count leakage |
| AUTH-002 | anon | Attempt create, react, report, block, mute, or appeal | Denied; no rows written |
| AUTH-003 | A | Create a post while supplying B as author_id | Server ignores/rejects forged identity; stored author is A only |
| AUTH-004 | A | Submit report with reporter_id=B | Server derives A from JWT; no forged reporter |
| AUTH-005 | A | Submit appeal with appellant_id=B | Server derives A; B's case cannot be accessed |
| AUTH-006 | expired/invalid JWT | Call every protected operation | Auth-required response; no writes |
| AUTH-007 | A | Modify editable profile metadata to claim moderator | No authorization change |
| AUTH-008 | A | Replay request with a different actor ID in body/header | Actor remains authenticated A; no impersonation |

## B. World Feed posts and author controls

| ID | Actor | Test | Expected result |
|---|---|---|---|
| POST-001 | A | Create valid text post within length limit | One published post owned by A |
| POST-002 | A | Create empty, whitespace-only, oversized, or invalid-encoding body | Validation failure; no row |
| POST-003 | A | Insert HTML/script payload | Stored/rendered as inert text; no script execution |
| POST-004 | A | Supply status=hidden, visibility=private, or reviewer fields | Protected values rejected/ignored; only approved v1 defaults |
| POST-005 | A | Update author_id, created_at, visibility, moderation status | Denied or immutable; state unchanged |
| POST-006 | A | Delete own post | Only A's post is deleted/soft-deleted according to retention design |
| POST-007 | A | Delete B's post | Denied; B's post unchanged |
| POST-008 | M | Hide/remove a post using approved moderation operation | State change only within authorized LIVE scope; audit event written |
| POST-009 | A | Call moderation operation directly | Denied; no moderation or audit mutation |
| POST-010 | B | Read hidden/removed post by guessed UUID | Not available; no body/author/status leakage |

## C. Feed pagination, filtering, and privacy

| ID | Actor | Test | Expected result |
|---|---|---|---|
| FEED-001 | A | Request first page with stable cursor ordering | Bounded page; stable timestamp+ID cursor |
| FEED-002 | A | Insert new posts between page requests | No duplicates or skipped eligible rows under documented cursor semantics |
| FEED-003 | A | Block B, then request feed containing B's posts | B's posts filtered before page limit and cursor calculation |
| FEED-004 | A | Mute B, then request feed | B's posts filtered for A only |
| FEED-005 | B | Request own feed after A blocks B | B does not learn A blocked them; B's own feed follows B's settings |
| FEED-006 | A | Compare feed counts, next cursor, search results with/without blocked/muted posts | No side channel reveals filtered records |
| FEED-007 | A | Query hidden/removed posts through filters or guessed cursors | No hidden content or metadata leaks |
| FEED-008 | A | Request oversized page size or malformed cursor | Bounded validation error; no unbounded query |
| FEED-009 | A | Attempt to set another user's country/language preferences | Cannot change another user's preferences |
| FEED-010 | A | Inspect first-release schema/API for coordinates | No precise coordinates are accepted or returned |

## D. Reactions

| ID | Actor | Test | Expected result |
|---|---|---|---|
| REACT-001 | A | React to eligible published P-B | One reaction associated with A |
| REACT-002 | A | Repeat same reaction request | Idempotent; no duplicate row |
| REACT-003 | A | Change reaction | One current reaction per A/post |
| REACT-004 | A | Remove own reaction | Own reaction removed only |
| REACT-005 | A | Forge user_id=B or react to hidden/nonexistent post | Denied/not available; no row |
| REACT-006 | anon | React to a post | Denied; no row |

## E. Reports and abuse controls

| ID | Actor | Test | Expected result |
|---|---|---|---|
| REPORT-001 | A | Report eligible P-B with allow-listed reason | Private receipt; report is not public |
| REPORT-002 | A | Use unsupported reason or oversized explanation | Validation failure; no report row |
| REPORT-003 | A | Forge reporter_id=B or target post's author | Server identity/target validation prevents forgery |
| REPORT-004 | A | Report nonexistent/hidden/unavailable target | Safe not-available response; no target detail leak |
| REPORT-005 | A | Submit duplicate report inside dedupe/cooldown window | Safe duplicate/rate-limit response; no duplicate case |
| REPORT-006 | A | Exceed configured report rate | Rate-limited; no extra report rows |
| REPORT-007 | A | Read B's report or the global report queue | Denied; no report content/identity leak |
| REPORT-008 | A | Change report status, reviewer, or resolution | Denied; state unchanged |
| REPORT-009 | M | Review an authorized report | Allowed only with explicit scope; audit event recorded |
| REPORT-010 | M | Review a report outside assigned/global scope | Denied; no state change |
| REPORT-011 | A | Submit a report | Post is not automatically removed solely because report was submitted |
| REPORT-012 | A | Submit repeated false reports | Rate/abuse controls apply without automatic punishment based only on dismissal |

## F. Block and mute privacy

| ID | Actor | Test | Expected result |
|---|---|---|---|
| SAFETY-001 | A | Block B | A's private block relation created |
| SAFETY-002 | A | Repeat block B | Idempotent; one relation only |
| SAFETY-003 | A | Unblock B | Only A→B relation removed |
| SAFETY-004 | B | Read A's block list or query who blocked B | Denied/not exposed |
| SAFETY-005 | A | Create block row claiming blocker_id=B | Denied; no forged row |
| SAFETY-006 | A | Block self | Validation failure |
| SAFETY-007 | A | Mute B | A's private mute relation created |
| SAFETY-008 | A | Repeat mute/unmute requests | Idempotent; consistent final state |
| SAFETY-009 | B | Read A's mute list or discover mute state | Denied/not exposed |
| SAFETY-010 | A | Try to delete B's block/mute row | Denied; B's settings unchanged |
| SAFETY-011 | A | Block or mute B, then inspect B's session/notifications | B is not notified and cannot identify A through the feature |
| SAFETY-012 | A | Block B then submit a report | Independent actions; block does not create a report |
| SAFETY-013 | A | Mute B then inspect global post state | Mute changes only A's feed; no global takedown |

## G. Appeals and moderator separation

| ID | Actor | Test | Expected result |
|---|---|---|---|
| APPEAL-001 | A | Appeal A's eligible moderation case | Private appeal receipt created |
| APPEAL-002 | A | Appeal B's case | Denied/not available; no case disclosure |
| APPEAL-003 | A | Forge appellant_id=B or reviewer_id=A | Server derives appellant; client cannot choose reviewer |
| APPEAL-004 | A | Appeal non-appealable or already closed case | Safe unavailable response |
| APPEAL-005 | A | Submit duplicate active appeal | Idempotent/duplicate response; one active appeal |
| APPEAL-006 | A | Read B's appeal or internal reviewer notes | Denied |
| APPEAL-007 | A | Change appeal status/outcome/reviewer | Denied; state unchanged |
| APPEAL-008 | M | Decide own original moderation case appeal where separation is required | Prevented or routed to M2 |
| APPEAL-009 | M2 | Review authorized appeal | Allowed only within review scope; immutable audit event |
| APPEAL-010 | M | Escalate self or assign moderator role to A | Denied; role store unchanged |
| APPEAL-011 | A | Guess audit-log IDs | No audit-log access |
| APPEAL-012 | M | Modify or delete an existing audit event | Denied; append-only evidence preserved |

## H. Database privileges and API exposure

| ID | Actor | Test | Expected result |
|---|---|---|---|
| ACL-001 | anon/authenticated | Inspect effective table grants | Only explicitly approved minimum privileges |
| ACL-002 | anon/authenticated | Attempt TRUNCATE/REFERENCES/TRIGGER/MAINTAIN where not required | Privilege denied |
| ACL-003 | anon/authenticated | Attempt schema CREATE or unapproved function EXECUTE | Denied |
| ACL-004 | API client | Call every exposed RPC without required authorization | Denied; no data disclosure |
| ACL-005 | API client | Try private-schema helper through PostgREST | Exposure matches explicit schema configuration; no assumption |
| ACL-006 | reviewer | Inspect SECURITY DEFINER functions | Fixed safe search_path, qualified names, least-privilege owner and explicit auth checks |
| ACL-007 | authenticated | Attempt direct write to audit, moderator, report review, appeal decision fields | Denied |
| ACL-008 | deployment role | Create a disposable table in test schema | Default privileges match least-privilege policy |
| ACL-009 | anon/authenticated | Access server-only push delivery ledger | Denied; server-side path remains functional |
| ACL-010 | browser bundle | Search built JS, source maps, PWA cache for service-role credentials | No secret present |

## I. Reliability, idempotency, and operational safety

| ID | Scenario | Expected result |
|---|---|---|
| REL-001 | Double tap / concurrent duplicate block | One final relation; stable response |
| REL-002 | Concurrent duplicate report | Dedupe/rate rule enforced atomically |
| REL-003 | Client times out after server commit | Retry returns safe confirmed current state; no duplicate |
| REL-004 | Client loses network before commit | UI shows unconfirmed/failure; no false success |
| REL-005 | Expired token during operation | Auth-required; no partial unauthorized write |
| REL-006 | Server 5xx | Generic safe response with correlation ID; no SQL/stack trace |
| REL-007 | Rate limit under concurrent requests | Atomic server-side limit; no bypass through parallel sessions |
| REL-008 | Database constraint violation | Safe mapped error; no raw SQL details |
| REL-009 | Repeated page fetch after network retry | Cursor semantics remain stable |
| REL-010 | Audit insert fails during moderation mutation | Entire moderation transaction fails or uses a rigorously designed durable outbox; never silently moderate without required audit |

## J. Existing product regression

Run independently from the new LIVE test suite:
- [ ] Password sign-in and sign-up flow unchanged.
- [ ] Private chat membership and message read/write unchanged.
- [ ] Group chat permissions unchanged.
- [ ] Replies, reactions, read receipts, and status behavior unchanged.
- [ ] Voice message storage and access unchanged.
- [ ] Push notifications and call signaling unaffected.
- [ ] Community join requests, moderators, reports, and message policies are tested against their own existing matrix.
- [ ] No changes to `clever-task`.
- [ ] No unexpected Edge Function, Storage, Auth, or Realtime changes.

## Execution report template

For each run, record:
- Environment/project label (never credentials).
- Migration commit and app build commit.
- Test ID, actor class, timestamp, request correlation ID.
- Expected and actual response.
- Expected and actual database state.
- Pass/fail/blocked and evidence link.
- Defect severity and remediation commit.

Do not mark a test passed because its SQL appears correct or because an API returned an error. Verify the persisted state and cross-account isolation.

## Release blockers

Any cross-user read/write, forged identity, client moderator escalation, internal report/appeal disclosure, hidden-content side channel, destructive client privilege, missing required audit event, existing-chat regression, exposed secret, or false-success UI state blocks release.

## Explicit non-actions

- No test case in this document has been executed.
- No database, migration, API route, RPC, Edge Function, UI, or production setting has been changed.
- No isolated Supabase project has been created.
- No production deployment is authorized.
- The `clever-task` Edge Function remains untouched.
