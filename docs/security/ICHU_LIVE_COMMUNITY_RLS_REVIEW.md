# ICHU LIVE — Community Authorization Review and Release Gate

**Review date:** 2026-12-22
**Project:** `vgnxiqsyupcqdojbwrlq` (read-only inspection)
**Branch:** `feature/ichu-live-foundation`
**Status:** Findings documented only. No production SQL, policies, functions, data, or settings were changed.

## Executive summary

The existing Community RLS policies contain several self-comparisons where an inner alias is compared to itself (for example, `cm.chat_id = cm.chat_id` or `s.chat_id = s.chat_id`) instead of being correlated to the row being protected. These predicates do not enforce the intended same-community boundary.

This is a security release blocker for connecting ICHU LIVE to the existing Community backend. Depending on the policy, a user who has a moderator record in any community may satisfy checks intended to require moderation in the specific community being accessed. An open-community setting may also be treated as sufficient without matching the target chat. This is a policy review finding, not a claim that an exploit has been performed.

## Confirmed policy predicates requiring correction

The following policy expressions were read from `pg_policies` in the production project:

| Table | Policy | Observed predicate | Intended correlation |
|---|---|---|---|
| `chat_members` | Community admins add approved join requests | `cm.chat_id = cm.chat_id` | `cm.chat_id = chat_members.chat_id` |
| `chat_members` | Community members join open communities | `s.chat_id = s.chat_id` | `s.chat_id = chat_members.chat_id` |
| `community_join_requests` | Owners review join requests | `cm.chat_id = cm.chat_id` | `cm.chat_id = community_join_requests.chat_id` |
| `community_join_requests` | Users request community membership | `s.chat_id = s.chat_id` | `s.chat_id = community_join_requests.chat_id` |
| `community_join_requests` | Users view own join requests or owners review | `cm.chat_id = cm.chat_id` | `cm.chat_id = community_join_requests.chat_id` |
| `community_moderators` | Read community moderators | `cm.chat_id = cm.chat_id` | `cm.chat_id = community_moderators.chat_id` |
| `community_reports` | Community admins update reports | `cm.chat_id = cm.chat_id` | `cm.chat_id = community_reports.chat_id` |
| `community_reports` | Members report community content | `cm.chat_id = cm.chat_id` | `cm.chat_id = community_reports.chat_id` |
| `community_reports` | Reporter and community admins view reports | `cm.chat_id = cm.chat_id` | `cm.chat_id = community_reports.chat_id` |
| `messages` | Community owner moderates messages | `cm.chat_id = cm.chat_id` | `cm.chat_id = messages.chat_id` |

The actual SQL policy definitions must be re-read immediately before preparing a migration. Do not apply these substitutions blindly: review the entire policy expression and preserve owner, member, request-status, and self-ownership checks.

## Other reviewed security properties

- RLS is enabled on the inspected Community tables.
- `private.is_chat_member(uuid)` is a SECURITY DEFINER SQL function with an empty search_path and checks both the requested chat ID and `auth.uid()`.
- `private.community_audience_visible(text,text)` is SECURITY DEFINER with an empty search_path and compares the target user's own preferences to the requested audience.
- `community_member_preferences` only exposes another member's location preferences when `show_location = true` and the viewer shares a Community membership. Keep location discovery opt-in; do not expose coordinates or exact live location.
- `community_reports` and moderation actions need same-chat moderator authorization and should not be exposed to ordinary members beyond submitting their own reports / reading their own report status.

## Required test matrix before any policy migration

Test through real authenticated sessions (not only SQL run as the database owner):

1. User A is a member of Community A only.
2. User B is a moderator of Community B only.
3. User C is the owner of Community C only.
4. User D is an unrelated authenticated user with no community membership.
5. Anonymous user.
6. A user with no moderator record anywhere.

For each role, test read, insert, update, and delete against:
- `chat_members`
- `community_join_requests`
- `community_moderators`
- `community_reports`
- `messages` with `chat_type='community'`

Required negative cases:
- Moderator B must not review requests, reports, members, or messages for Community A or C.
- A member of A must not read moderator-only records or reports for B or C.
- A user must not self-join a private, approval-only, invite-only, group, or unrelated chat by exploiting an open Community elsewhere.
- A user must not promote themselves or another user to moderator.
- A report's `chat_id`, `message_id`, and `reported_user_id` must refer to a consistent target within the same Community.
- A user must not update a message's sender, chat, moderation status, or other privileged fields through a broad UPDATE policy.
- Users must not discover members who have not opted in to location/profile discovery.

## ICHU LIVE architecture decision

Do not treat ICHU LIVE as a new `chat_type` or silently reuse the current global Community chat for all LIVE features.

Recommended staged design:
1. Keep the current ICHU LIVE preview shell isolated from production data.
2. Repair and test the existing Community authorization model in an isolated test environment before reusing its membership/reporting model.
3. Design separate LIVE data entities for public posts, rooms, events, RSVPs, reports, and moderation. Every entity must have explicit owner/host/member boundaries and RLS.
4. Start with text-only public World posts after policy tests pass. Do not enable audio/video, location discovery, or public people search in the same release.
5. Add Realtime only after access policies and expected subscription volume are reviewed. Realtime is not an authorization substitute.
6. Keep private chats, existing calls, `clever-task`, Auth, Storage buckets, and production records unchanged.

## Next safe engineering task

Prepare a migration proposal in the feature branch only after the full current policy definitions are re-fetched and reviewed. Test it against an isolated database or disposable local Supabase stack. Do not run DDL against production while the Supabase Preview branch is disabled and no isolated test database is available.

## Documentation basis

Supabase's current RLS guide states that authorization should be enforced in database policies for every client-accessible table, and its RLS examples use correlated row predicates. See:
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/docs/guides/getting-started/the-supabase-way-to-build


## Additional Supabase security advisor observations

The project's Supabase Security Advisor was also read on 2026-12-22:
- `public.message_push_deliveries`: RLS enabled but no policies exist (INFO). This generally means client access is denied unless access is intentionally provided through a trusted server-side path; verify its intended use before changing it.
- `public.test_ichu`: RLS enabled but no policies exist (INFO). Confirm whether this is a disposable test table and whether it should be archived or retained.
- Leaked password protection is disabled (WARN). This is an Auth hardening recommendation; it is not required for the ICHU LIVE preview shell. Review separately before changing sign-in behavior.
