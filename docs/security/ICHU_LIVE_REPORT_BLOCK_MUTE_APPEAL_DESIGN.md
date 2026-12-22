# ICHU LIVE — Report, Block, Mute and Appeal Safety Design

**Status:** Product and security design proposal only — not implemented.
**Date:** 2026-12-22
**Branch:** `feature/ichu-live-foundation`

## 1. Purpose and principles

This document defines user-safety controls for the first ICHU LIVE text-only World Feed. It is a design specification, not a deployed feature or database migration.

Principles:
- Give users immediate control over what they see and who can contact or interact with them.
- A report is a request for review, not proof of wrongdoing.
- Blocking and muting are user-controlled and reversible.
- Moderation decisions must be proportionate, documented, reviewable, and appealable.
- Automated detection can prioritize review, but must not be the sole decision-maker for consequential sanctions.
- Protect reporter identity and appeal details from public access.
- Do not expose precise location or infer a user's location from device data.
- Apply the same safety rules across Malayalam, English, Arabic, Hindi, and Urdu; support language-aware human review where possible.

## 2. User controls

### 2.1 Report a post

Entry points: post overflow menu and accessible post action.

Flow:
1. User chooses Report.
2. User selects one reason: spam, harassment, hate, sexual content, violence, misinformation, impersonation, or other.
3. Optional explanation, maximum 500 characters.
4. Show a confirmation that the report was received and that reports are reviewed; do not promise a specific outcome or time.
5. Offer an optional immediate Block or Mute action without requiring it.

Rules:
- Require a signed-in session.
- Server derives reporter identity and target post from the authenticated request.
- A report does not automatically hide a post or suspend an account.
- Do not show reporter identity, report count, internal queue status, or moderator notes to the reported user.
- Deduplicate repeated submissions from the same reporter for the same target/reason within a configurable cooldown, while preserving a safe way to add relevant new evidence.
- Rate-limit abusive reporting; do not punish a reporter merely because a report is not upheld.
- Provide a private receipt/reference ID for support follow-up.

### 2.2 Block a user

Entry points: profile menu and post overflow menu.

Expected behavior:
- Blocking is immediate for the blocking user and reversible from a Blocked users settings list.
- Hide the blocked user's posts from the blocker's World Feed and prevent new direct interactions between the two accounts in any future ICHU LIVE feature that adopts this block list.
- Do not notify the blocked user that they were blocked.
- Do not reveal the blocker's identity through API errors, search results, or public profile fields.
- A block must not delete the other person's content globally or automatically trigger moderation.
- Existing public posts may remain visible to other users; decide whether the blocker can reveal an individual hidden post through an explicit “show anyway” action. Default recommendation: keep it hidden with no accidental reveal.
- Blocking is not a substitute for reporting imminent threats or illegal content.

### 2.3 Mute a user

Expected behavior:
- Muting hides the muted user's posts from the muting user's feed but does not prevent the muted user from using the service.
- Muting is private and reversible.
- No notification is sent to the muted user.
- Mute and block are separate controls; a mute must not silently prevent all future contact or create a moderation case.
- If direct messages are introduced later, product design must explicitly decide whether mute affects notifications, inbox visibility, or both.

### 2.4 Unblock and unmute

- Provide a settings list with user display name and avatar only where necessary.
- Confirm before unblocking if the action restores visibility or interactions.
- Unblocking/unmuting affects future feed filtering; it does not restore deleted or moderator-removed posts.
- Do not expose private block/mute lists to other users or public endpoints.

## 3. Moderation workflow

Proposed states:
- `open`: awaiting review.
- `reviewing`: assigned to a reviewer.
- `actioned`: a moderation action was applied.
- `no_violation`: reviewed and no policy breach found.
- `duplicate`: merged with an existing case.
- `appealed`: appeal received and awaiting independent review.
- `closed`: review process completed.

Workflow:
1. Intake validates session, target, reason, and rate limits.
2. A queue prioritizes credible safety risk, repeated behavior, and time sensitivity; it must not use protected personal attributes.
3. Reviewer sees only the evidence and personal data needed for the case.
4. Reviewer records a reason code, action, and concise internal rationale.
5. The system records an append-only audit event.
6. User-facing notices explain the action and provide an appeal route where applicable.
7. A different reviewer handles an appeal where staffing permits.

Possible post-level outcomes:
- No action.
- Add warning/interstitial pending review.
- Hide post pending further review for clearly defined high-risk cases.
- Remove post for a confirmed policy violation.

Possible account-level outcomes, requiring a separate policy and stronger review:
- Warning.
- Temporary feature restriction.
- Temporary suspension.
- Permanent suspension only with documented severe/repeated grounds and an appeal path.

Do not add account-level penalties to the first World Feed release unless the policy, reviewer capacity, evidence retention, and appeal process are ready.

## 4. Appeals

Who may appeal:
- The author of a post that was hidden or removed.
- A user whose LIVE feature access was restricted, if such restrictions are introduced later.

Flow:
1. Notice states what action was taken, a concise policy category, when it occurred, and how to appeal.
2. Appeal form accepts a bounded explanation (proposed maximum 1,000 characters) and optional relevant context.
3. Server derives appellant identity and original case/action.
4. One appeal per action by default; allow an additional appeal only for materially new evidence or a documented process error.
5. A reviewer who did not make the original decision reviews the appeal where feasible.
6. Outcome is recorded: uphold, reverse, or modify.
7. User receives a clear outcome and next-step information, without exposing reporter identity or internal security signals.

An appeal must not automatically restore content while review is pending. For low-risk content decisions, the service may choose to restore promptly when the original action is not adequately supported; define this in the published policy.

## 5. Data separation and access model

Conceptual records only; exact schema is subject to disposable-database review.

- `live_user_blocks`: blocker ID, blocked user ID, created timestamp; unique pair; no public reads.
- `live_user_mutes`: muter ID, muted user ID, created timestamp; unique pair; no public reads.
- `live_post_reports`: reporter ID, post ID, reason, bounded details, state, timestamps; only reporter's own receipt and authorized moderation access.
- `live_moderation_cases`: case state, assignment, linked reports, target, timestamps; moderator-only.
- `live_moderation_audit`: append-only actor/action/reason/prior-state/new-state events; trusted internal access only.
- `live_appeals`: appellant, action/case reference, bounded explanation, state, outcome; appellant sees own appeal status, authorized reviewers see case details.

Access rules:
- Users can create/delete only their own block and mute relationships.
- Users cannot enumerate who blocked or muted them.
- Users can submit reports and appeals only as themselves.
- Ordinary users cannot read reports, moderation cases, audit logs, reviewer assignments, or internal notes.
- Moderators cannot self-appoint or modify their own role.
- All moderator actions are server-authorized and audited.
- Do not rely on hidden UI controls as authorization. Enforce access in database policies and trusted server routes.
- Never expose service-role credentials to browser code.

## 6. Feed filtering order

For an authenticated user's feed, the server must:
1. Select only published/visible posts.
2. Exclude posts from accounts the viewer has blocked or muted.
3. Apply explicit language/country filters selected by the viewer.
4. Apply stable cursor pagination.
5. Return only the minimal public author/post fields.

The filtering must happen before pagination so a page does not return fewer items merely because blocked/muted authors were filtered on the client. Counts and cursors must not reveal hidden users or hidden moderation states.

## 7. Safety and abuse tests

Required positive and negative tests:
- User A can create and remove their own block/mute records.
- User A cannot create, read, change, or delete User B's block/mute records.
- User A cannot discover that User B blocked or muted them.
- A blocked/muted author is filtered from A's feed, but remains visible to unrelated User C if the post is public and allowed.
- Blocking does not delete the author's post or automatically create a report.
- A report cannot be submitted for a nonexistent or inaccessible target.
- Reporter identity is always derived from the verified session.
- Reporters cannot read other reports, queue status, moderator notes, or reviewer identity.
- A non-moderator cannot assign cases, hide posts, remove posts, or change case status.
- A moderator cannot change their own role or bypass audit logging.
- Appeals are tied to the original action and appellant; one user cannot appeal for another.
- Appeal review is independent of the original reviewer where feasible.
- Feed filtering happens before pagination and does not leak blocked/muted accounts in totals or cursors.
- All five locales provide clear confirmation, error, empty, undo, and appeal states.
- Accessibility: controls have clear labels, confirmation for consequential actions, and keyboard/screen-reader support.

## 8. Product decisions required

Before implementation, approve:
- Whether blocking should also prevent future direct messages/calls if those ICHU LIVE features are later added.
- Whether a blocked user's existing posts stay hidden with no reveal option.
- Whether mute hides feed posts only or also notifications in future features.
- Which post-level actions may be taken pending urgent review.
- Whether account-level sanctions are excluded from v1 (recommended).
- Appeal submission window and target response service level; do not publish a promise until reviewer capacity exists.
- Evidence and report retention periods, deletion/legal-hold handling, and access audit retention.
- Human reviewer coverage for Malayalam, English, Arabic, Hindi, and Urdu.

## 9. Release gate

This document does not authorize implementation. No database, RLS, grants, Edge Functions, secrets, storage, production settings, or deployment may be changed from this proposal.

Proceed only after an isolated disposable Supabase test environment exists, the migration/deployment workflow is verified, product decisions are approved, and positive/negative tests pass. Manual Android testing and privacy review are required before production approval.

Preserve existing private chats, groups, statuses, calls, and Community behavior. This work must not modify the `clever-task` Edge Function.
