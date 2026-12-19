# ICHU FIND — v1 documentation consistency audit

Status: REVIEW NOTE ONLY — no implementation or production changes.
Branch: `development/super-app-foundation`.

## Scope checked

Compared the canonical v1 contract, member UI specification, product-decision proposal, RLS/Storage/RPC contract, and free-only implementation checklist.

## Aligned requirements

- Listing states: `pending`, `published`, `resolved`, `closed`, `removed`.
- Contact states: `pending`, `accepted`, `declined`, `cancelled`, `closed`; expiry is timestamp-based, not a stored state.
- Report states: `open`, `reviewing`, `actioned`, `dismissed`.
- “Needs changes” maps to pending plus owner-safe `owner_review_note`; rejection maps to removed plus an owner-safe note.
- FIND moderator authority comes only from a dedicated private registry; Community moderators do not inherit it.
- Browse is authenticated-member-only; public product wording does not mean anonymous internet access.
- Photo upload remains disabled unless secure, genuinely free processing and EXIF/GPS removal are verified.
- Accepting a contact request does not create a chat or modify existing chat membership in v1.
- No paid branch/project/trial, production SQL, or production testing.

## Proposed values — not approved or active

- Categories: documents, keys, electronics, bags, jewellery, clothing, pets, other; prohibited goods excluded.
- Listing lifetime: 14-day default, 30-day maximum; renewal requires review.
- Pending contact expiry: 7 days.
- Initial account limits: 3 listings, 10 contact requests, 5 reports per rolling 24 hours.
- Retention: 30 days for expired/resolved/closed listings; 90 days for removed evidence and closed/expired contact requests; 180 days for resolved reports; one year for minimal audit events.

All values above remain recommendations in `ICHU_FIND_V1_PRODUCT_DECISIONS_PROPOSAL.md`. They must not be encoded as live behavior until the user explicitly approves them and privacy/legal review is complete.

## Remaining blockers

1. Explicit product approval of categories, expiry, renewal, limits, retention, and appeal policy.
2. Verified zero-cost isolated test environment; production must not be used as a test sandbox.
3. Secure moderator/admin bootstrap at zero cost.
4. Fully specified server-side rate limiting, retention/deletion, account deletion, and report/appeal access.
5. A tested free media-processing route; otherwise keep images unavailable.
6. A complete endpoint contract for owner edits and moderator queue, with grants/RLS/authorization tested together.
7. Manual Android Chrome/PWA and existing-chat regression testing after actual UI implementation.

## Verification status

This is a documentation comparison only. It is not a penetration test, SQL validation, or runtime test. GitHub Actions workflow `ICHU feature guide validation` run #72 (run ID `50464597910`) completed with conclusion `success` for the current PR head commit `2a6cc70fb2c306502878efd241872b32e91e3d0d` (queried 2026-12-19). This confirms that workflow's automated checks only; it does not validate Supabase RLS/SQL, runtime behavior, moderation, or Android/PWA flows.

## Current implementation status

ICHU FIND remains documentation-only. No SQL has been executed; no database objects, Storage bucket, policies, grants, RPCs, Edge Functions, or feature UI have been created or deployed. No production data has been used for testing. No paid resource has been started.
