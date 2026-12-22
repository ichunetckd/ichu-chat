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
