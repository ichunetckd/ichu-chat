# ICHU FIND — v1 product decisions proposal

Status: RECOMMENDATIONS FOR REVIEW — not approved, not implemented.
Branch: development/super-app-foundation.
This document proposes conservative defaults to close product-policy gaps. It does not authorize SQL, UI, moderation operations, paid services, or production changes. The free-only constraint remains mandatory.

## 1. Recommended category allowlist

Use the existing UI-spec list as the starting allowlist:
- Documents
- Keys
- Electronics
- Bags
- Jewellery
- Clothing
- Pets
- Other

Safety constraints:
- “Documents” must not invite identity-document numbers, bank cards, passports, or photos containing personal data. Prefer a warning and no document-image upload.
- “Pets” notices must not publish a home address, exact current location, or owner phone number.
- “Other” receives normal human moderation.
- No weapons, controlled items, drugs, cash/financial instruments, or prohibited goods category.
- Store stable category keys; translate labels in the app locale rather than storing translated strings.

## 2. Recommended expiry defaults

- Listing default: 14 days, maximum 30 days from creation or latest approved renewal.
- Renewal: owner may request one renewal while published; renewal returns the listing to pending for review and resets expiry only after approval.
- Contact request: expires 7 days after creation if still pending.
- Expiry is enforced server-side using timestamps; no separate expired stored status.
- Expired records are hidden from browse and active inbox/outbox. They remain subject to the retention policy below.

These values are proposed defaults, not active database rules.

## 3. Recommended abuse limits for initial closed test

Suggested starting ceilings, subject to load and abuse review:
- Listing creation: 3 per account per rolling 24 hours.
- Contact requests: 10 per account per rolling 24 hours; maximum one pending request per account/listing pair.
- Reports: 5 per account per rolling 24 hours; one open report per account/listing pair.
- Text lengths remain as defined in the canonical schema.
- Apply server-side per-account limits first. Add IP-based limits only if a privacy-preserving, no-cost implementation is available; do not collect extra device fingerprints.
- Return a generic rate-limit response with retry guidance; do not reveal internal anti-abuse thresholds.

These limits must be configurable server-side and tested for false positives before public release.

## 4. Recommended retention proposal

- Expired, resolved, and closed listings: retain for 30 days, then delete or anonymize unless linked to an active report or legal/safety hold.
- Removed listings: retain restricted evidence for 90 days, then delete or anonymize unless an active appeal/report requires longer.
- Contact requests: retain for 90 days after closure/expiry, then delete or anonymize.
- Reports and moderation evidence: retain for 180 days after final resolution, then delete or anonymize unless a documented safety/legal hold applies.
- Moderator audit events: retain for 1 year with minimal necessary fields; no message bodies, credentials, tokens, phone numbers, or unrelated profile data.
- Account deletion must remove or anonymize user-linked data where possible, while preserving only narrowly justified abuse/audit evidence for the stated retention period.
- Publish the final retention schedule in the first-use notice and privacy information before enabling the feature.

Retention periods are proposals and require legal/privacy review before adoption.

## 5. Review-note and appeal proposal

- Owner-visible `owner_review_note` must be short, factual, non-sensitive, and safe to disclose.
- Internal moderator discussion belongs only in restricted audit/moderation records, never in owner-visible notes.
- “Needs changes” stays stored as `pending`; “Rejected” is a UI label for `removed`.
- Provide an appeal/report-review request through a separate protected workflow. Do not let the original reviewer decide their own appeal.
- Appeal deadlines and maximum attempts remain open until moderation capacity is known.

## 6. Accepted contact handoff

For v1, do not automatically create or alter an existing private chat membership.
- First release may show accepted state and an in-app next-step message.
- Automatic private-chat handoff is deferred until a separate integration design proves that it cannot expose existing chat history, bypass membership controls, or change current chat behavior.
- Never reveal phone/email automatically.

## 7. Moderator/admin bootstrap

No moderator console or self-service appointment flow should ship until a no-cost, secure bootstrap process is reviewed.
- No client-side role flag, profile metadata, Community moderator record, hardcoded UUID, or shared browser secret may grant authority.
- If a secure admin bootstrap cannot be achieved safely on the existing free environment, keep listings pending and defer public launch rather than inventing an insecure shortcut.

## 8. Open product approval items

The recommendations above need explicit review before implementation:
- Category list and prohibited-category rules.
- Listing and contact expiry values.
- Rate limits.
- Retention schedule and legal/privacy review.
- Appeal workflow.
- Whether v1 should launch without photos and without automatic chat handoff (recommended: yes).

## 9. Cost and release boundary

- No paid Supabase branch/project, compute, add-on, external API, or free trial conversion.
- No production SQL, grants, RLS, Storage, RPC, Edge Function, or UI activation from this proposal.
- If safe isolation or secure moderation cannot be achieved at zero cost, pause backend launch.
- Normal user internet/data charges may apply.

## 10. Current status

Proposal only. No settings or database rules have been changed. No SQL has been executed. No ICHU FIND feature is live.
