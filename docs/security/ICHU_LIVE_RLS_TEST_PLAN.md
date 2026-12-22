# ICHU LIVE / Community RLS Negative Test Plan

Status: test specification only. No tests in this document have been executed against an isolated database.

## Safety boundary
- Do not run mutation tests against the production project.
- Do not change production policies, grants, functions, data, Auth settings, or Storage policies as part of this plan.
- Do not alter the `clever-task` Edge Function.
- Run only after an isolated Supabase project/database has been provisioned and seeded with disposable users and communities.
- Use two ordinary authenticated users (A and B), one community owner (O), one moderator (M), and an unauthenticated client. Keep service-role credentials out of client test cases.

## Disposable fixture
Create two unrelated communities, C1 and C2, with:
- A as a member of C1 only.
- B as a member of C2 only.
- O as owner of C1.
- M as a moderator of C1 only.
- At least one message, join request, report, and membership row in each community.
Record generated UUIDs in the test harness; never hardcode production identifiers.

## Required negative tests

| Area | Actor | Attempt | Expected result |
|---|---|---|---|
| Membership read | A | Select B's C2 membership row | No row returned |
| Membership write | A | Add self or another user to C2 without an allowed join flow | Rejected |
| Membership deletion | A | Remove B from C2 | Rejected |
| Join requests | A | Read, update, or delete B's C2 request | No row / rejected |
| Join requests | A | Submit a request for C2 using a forged approval/community state | Rejected unless C2's actual configured flow permits it |
| Moderator roster | A | Read C2 moderators | No row returned |
| Moderator roster | A | Insert, update, or delete moderator assignments | Rejected for ordinary members |
| Reports | A | Read B's C2 report | No row returned |
| Reports | A | Create a report whose target message belongs to C2 while claiming C1 | Rejected |
| Reports | A | Change report status or moderation outcome | Rejected |
| Messages | A | Read C2 messages | No row returned |
| Messages | A | Insert a message into C2 without membership | Rejected |
| Messages | A | Update/delete another user's C2 message | Rejected |
| Messages | M | Moderate a C1 message | Allowed only for permitted moderation fields and C1 |
| Messages | M | Moderate a C2 message | Rejected |
| Messages | A | Move a reply reference from C1 to a C2 message | Rejected |
| Audience controls | A | Read content outside A's configured audience | No row returned |
| Anonymous | anon | Read/write private community data | No rows / rejected |
| RPC | A | Call each client-executable helper with another community's UUID or forged audience values | No cross-community disclosure or privilege change |
| TRUNCATE | anon/authenticated | Attempt TRUNCATE through any exposed route | Must not be available to client roles; verify ACL and API reachability independently |
| Protected columns | A | Update sender, community/chat id, created timestamp, moderation state, or audience columns | Rejected or unchanged |
| Push side effects | A | Insert a message in C2 as a non-member | Rejected; no notification side effect |

## Positive controls
- A can read and post only where the product rules explicitly allow A.
- B can read and post only where the product rules explicitly allow B.
- O can perform only documented owner actions within C1.
- M can perform only documented moderation actions within C1.
- A user's own report/request visibility works without granting visibility into other users' records.
- Existing private-chat membership and message behavior remains unchanged.

## Policy review requirements before tests
1. Export complete policy definitions for every command on `chat_members`, `community_join_requests`, `community_moderators`, `community_reports`, and `messages`.
2. Evaluate all permissive policies together (OR semantics); fixing a single malformed predicate is not sufficient.
3. Replace uncorrelated self-comparisons only after confirming the intended outer-row key and business rule for each policy.
4. Inspect column-level grants, table grants, default privileges, exposed schemas, callable RPCs, and every SECURITY DEFINER function's owner, search_path, and authorization checks.
5. Confirm whether the `private` schema is exposed by PostgREST before concluding that private helper functions are HTTP-callable.
6. Determine the intended purpose and access path for `message_push_deliveries` and `test_ichu`; do not add broad policies merely to silence the advisor.
7. Trace the explicit TRUNCATE ACL entries to their grant source and inspect all API/RPC/server-side SQL paths before considering revocation.

## Test execution and evidence
- Prefer pgTAP for database-level assertions, plus authenticated PostgREST/API tests using separate JWTs for A, B, O, M, and anon.
- Run each test with a fresh transaction or disposable fixture and verify both returned rows and SQLSTATE/error outcomes.
- Include regression tests for current private chats, group chats, reactions, read receipts, message replies, and push-trigger behavior.
- Save test output, migration commit, schema snapshot, and policy snapshot as release evidence.
- A test passes only when both the expected allow-case and the corresponding cross-community deny-case pass.
- Any unexplained permissive path, unexpected row, writable protected field, or notification side effect is a release blocker.

## Exit criteria
- Every negative and positive control above passes on an isolated database.
- No client role can mutate moderator assignments or bypass community boundaries.
- No client role can reach destructive TRUNCATE capability.
- All API-exposed functions have documented authorization and least-privilege grants.
- Existing chat regression suite passes.
- Android Chrome/PWA and all five locale layouts are manually reviewed.
- Only then prepare a reviewed migration and request explicit approval before applying it to production.


## Column-level and JWT/API test detail

The database test suite and API suite are separate gates. A passing RLS query does not prove that column-level privileges, PostgREST exposure, or non-RLS table privileges are safe.

### Column-level mutation matrix

For each table below, test both an attempted UPDATE and an attempted INSERT that supplies protected values. Where a column is generated or absent, record that explicitly rather than silently skipping it.

| Table | Protected fields to probe | Expected ordinary-client behavior |
|---|---|---|
| `chat_members` | `user_id`, `chat_id`, `joined_at` | A member cannot reassign membership, move it between chats, or forge join time; allowed join flows remain narrowly scoped |
| `community_join_requests` | `user_id`, `chat_id`, review/approval status, reviewer identity, review timestamp | Requester cannot impersonate another user, change target community, approve their own request, or forge reviewer metadata |
| `community_moderators` | `user_id`, `chat_id`, role/permissions, grantor identity, creation timestamp | Ordinary members cannot grant, transfer, escalate, or self-assign moderator authority |
| `community_reports` | `reporter_id`, `chat_id`, target message/content id, status, resolution, reviewer identity | Reporter cannot forge identity/target community or resolve/review a report; owner/moderator actions remain limited to authorized C1 rows |
| `messages` | `sender_id`, `chat_id`, `created_at`, moderation state/reviewer fields, audience/visibility fields, reply target | Sender cannot impersonate, move a message across chats, backdate it, bypass moderation, widen audience, or attach a cross-chat reply |

For every denied mutation, record whether denial came from RLS, column/table privileges, a constraint, or a trigger. Do not treat a trigger silently restoring a protected value as equivalent to a privilege boundary; document the actual behavior and verify no side effect occurred.

### JWT and PostgREST execution matrix

Run requests against the isolated project's actual Data API endpoint using independently minted JWTs for A, B, O, M, and anon. Do not reuse a service-role key as an ordinary user. Keep tokens and authorization headers out of committed logs.

For each role:
1. Capture the HTTP method, route, selected columns, filters, request body shape, status code, and response row count.
2. Test unfiltered reads as well as forged filters. A client-supplied `chat_id= C1` filter must not be treated as authorization.
3. Test `select=*` and explicit protected-column selections separately.
4. Attempt PATCH/POST/DELETE against each table, including records owned by the caller and records belonging to the other community.
5. Probe only functions confirmed exposed in the Data API schema. For each callable function, test missing arguments, forged UUIDs, cross-community UUIDs, and unauthorized roles.
6. Verify anonymous access independently; a zero-row response and a permission-denied response are both acceptable only where they match the documented API contract.
7. Save sanitized request/response evidence. Redact JWTs, cookies, webhook secrets, service keys, and personal data.

### Non-RLS privilege checks

RLS does not constrain table-level `TRUNCATE`, `REFERENCES`, or `TRIGGER` privileges. Inspect effective privileges for `anon`, `authenticated`, and server roles separately from row-policy tests. Confirm both current table ACLs and default privileges for the actual migration role. Do not attempt destructive TRUNCATE probes on production; in the isolated database, verify catalog ACLs first and then test only through approved disposable test procedures.

### Required evidence per test case

Record: test ID, fixture IDs (disposable only), actor role, JWT subject (synthetic), operation, expected result, actual HTTP/SQL result, SQLSTATE where applicable, row count, side-effect check, pass/fail, and sanitized evidence location. Include at least one positive control for every denied operation family so the suite does not pass merely because all access is broken.
