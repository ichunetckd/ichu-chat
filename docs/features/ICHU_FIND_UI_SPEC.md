# ICHU FIND — member UI and moderation dashboard specification

Status: UX specification only. No application UI, database, or dashboard has been deployed.
Branch: `development/super-app-foundation`.
Product-policy values below remain proposals until explicitly approved.

## Product placement

ICHU FIND is a separate destination in the ICHU CHAT feature directory, not a new bottom-navigation tab. Keep Chats / Groups / Status / Calls unchanged.
- Entry: feature tile in the feature directory / More area and contextual Help.
- No new top-level icon row or duplicate navigation.
- Show “Coming soon” until backend, moderation and security gates pass. Never render a working-looking submit action while backend is unavailable.

## Member screens

### 1. Browse

Header: ICHU FIND
Intro: “Lost something or found an item? Help it reach its owner.”
- Filters: Lost / Found.
- Category filter uses stable keys: Documents, Keys, Electronics, Bags, Jewellery, Clothing, Pets, Other. This allowlist is proposed and requires approval. Do not offer categories for weapons, controlled items, drugs, cash/financial instruments, or prohibited goods.
- Documents category must not invite identity-document numbers, bank cards, passports, or personal-data images.
- Optional broad-area filter; never request GPS permission.
- Search title/description; sort newest first.
- Show only published, unexpired listings.
- Listing card: Lost/Found, short title, category, broad area if supplied, posted date and expiry. No phone, email, exact address, precise coordinates, reporter identity or private message.
- No matching listings / try another category or area. Show create action only when feature is enabled.

### 2. Listing detail

Show approved content, broad area and expiry.
- “I may have information” opens a private contact request.
- “Report listing” opens a reason picker.
- Owner sees “Mark resolved”, “Close listing” and “Edit”.
- No direct contact details.
- Safety reminder: meet in a public place; do not share OTPs, passwords, bank details or payment links.

### 3. Create listing

Short, accessible, single-column form:
- Lost / Found (required).
- Category (required; stable category key translated by locale).
- Title (1–100 characters).
- Description (up to 1,500 characters).
- Broad area (optional town/ward only, up to 80 characters).
- Photo upload is hidden/disabled in v1 unless a secure, genuinely free server-side content validation, decode/re-encode and EXIF/GPS stripping path has been verified. Do not accept raw images as a fallback. No identity-document images.
- Expiry selector: proposed default 14 days, maximum 30 days; not active until approved.
- Preview before submit.

Before submit, explain that phone number and exact location are not shown, listings are reviewed, and sensitive information must not be included. After submit, show server-confirmed “Awaiting review”; owner may view/edit/close pending listings. Material edits to published listings return them to pending. Do not promise a publication time before a moderation SLA exists.

### 4. My listings

Tabs: Pending review, Published, Resolved/Closed.
- Pending: edit, close.
- Published: edit (returns to review), mark resolved, close.
- Resolved/Closed: view; reopening only through a fresh review flow if approved.
- Removed: show only an owner-safe reason. Appeal UI remains deferred until a separately reviewed appeal workflow is approved; never expose internal moderator notes.

### 5. Contact request

Requester sends a message up to 500 characters. Owner receives a private request with Accept / Decline.
- Proposed expiry: 7 days while pending; not active until approved and implemented server-side.
- Accept changes only the contact-request state in v1 and displays a safe next-step message.
- Do not automatically create a private chat, reuse a chat ID, or alter existing chat membership. Automatic chat handoff is deferred for separate review.
- Keep phone/email hidden unless both parties explicitly choose to share outside the app.
- Add block/report controls and server-side anti-spam limits.

### 6. Report listing

Reasons: scam/fraud, unsafe or prohibited item, personal information exposed, misleading/duplicate, harassment, other. Optional details up to 1,000 characters.
- Explain that the report is private and reviewed by the safety team.
- Reporter sees only their own report's safe status; listing owner never sees reporter identity.

## Moderator dashboard

Protected route or separate admin surface. Hiding a button is not security; every read/write must be server-authorized.
- Queue: pending listings and open reports; show only information needed for review.
- Review detail: listing content and, only if later approved, image through a private short-lived access path.
- Safety checklist: personal data, exact location, identity document, suspicious payment request, prohibited/unsafe item, harassment, image rights.
- Allowed outcomes map to canonical states: approve → `published`; request changes → `pending` plus safe `owner_review_note`; remove/reject → `removed` plus safe owner note.
- Do not add a separate “hidden/investigation” stored state in v1. If investigation is needed, keep the listing unavailable and use the existing safe moderation workflow; internal notes remain private and audited.
- Every action is atomic and audited; reviewer cannot review their own listing/report.
- Moderator administration is admin-only; no console or self-service appointment until secure zero-cost bootstrap is reviewed.

## Localization and accessibility

All visible labels/errors use the existing locale system: Malayalam, English, Arabic, Hindi, Urdu. No hardcoded English fallback in Malayalam mode. Arabic and Urdu need genuine RTL for forms, filters, cards and modal actions. Accessible labels, keyboard/screen-reader support, destructive-action confirmation, draft preservation on recoverable errors, locale-aware dates/numbers.

## First-use notice

Explain purpose, authenticated-member visibility, private information, photo restrictions, contact requests, reporting/blocking, proposed expiry/retention, and that GPS permission is not needed. Reopen from Help / Settings. Do not promise “free forever”; normal provider data charges may apply.

## Rollout gates

1. Genuinely free isolated backend test environment verified; never use production as a test sandbox.
2. Schema, RLS, grants, endpoints, moderator authority and retention approved and tested.
3. Member UI behind a feature flag; fixtures clearly marked as test data.
4. Moderator dashboard has server-side authorization.
5. Locale completeness and RTL checks pass.
6. Manual Android Chrome/PWA and existing-chat regression checks pass.
7. Small cohort only after abuse/moderation capacity is ready.
8. Production rollout only after explicit approval and rollback plan.

## Explicit non-goals for v1

No live/background tracking, public phone/email, payments/deposits/delivery fees/escrow, AI auto-approval, public comments/open listing chat, marketplace sales/auctions, automatic chat creation, or photo upload without verified secure free processing.
