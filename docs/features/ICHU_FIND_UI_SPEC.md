# ICHU FIND — member UI and moderation dashboard specification

Status: implementation-ready UX specification only. No application UI, database, or dashboard has been deployed.
Branch: `development/super-app-foundation`.

## Product placement

ICHU FIND is a separate destination in the ICHU CHAT feature directory, not a new bottom-navigation tab. This keeps the existing Chats / Groups / Status / Calls navigation unchanged.

Entry points:
- A feature tile in the app's feature directory / More area.
- A contextual Help entry describing safe lost-and-found use.
- No new top-level icon row and no duplicate navigation.

The tile must show a clear state: “Coming soon” until backend, moderation and storage gates pass. Do not render a working-looking submit button while the backend is unavailable.

## Member screens

### 1. Browse
Header: ICHU FIND
Intro: “Lost something or found an item? Help it reach its owner.”
Controls:
- Two clear filters: Lost / Found.
- Category filter: Documents, Keys, Electronics, Bags, Jewellery, Clothing, Pets, Other. Category list is subject to safety review.
- Optional broad-area filter; never ask for GPS permission.
- Search title/description.
- Sort newest first; hide expired, removed and unresolved moderation states.

Listing card:
- Optional approved thumbnail.
- Lost / Found label.
- Short title and category.
- Broad area only, if supplied.
- Posted date and expiry.
- “View details” action.
- No phone, email, exact address, precise coordinates, reporter identity, or private message.

Empty states:
- “No matching listings yet.”
- “Try another category or area.”
- “Post a lost/found item” only when feature is enabled.

### 2. Listing detail
Show the approved content, broad area and expiry.
Actions:
- “I may have information” opens an in-app contact request.
- “Report listing” opens a reason picker.
- Owner sees “Mark resolved”, “Close listing”, and “Edit”.
- Do not show direct contact details.
- Show a short safety reminder: meet in a public place; do not share OTPs, passwords, bank details, or payment links.

### 3. Create listing
Use a short, accessible, single-column form:
- Lost / Found (required).
- Category (required).
- Title (required, 1–100 characters).
- Description (required, up to 1,500 characters).
- Broad area (optional; town/ward only, up to 80 characters).
- Photo (optional; one image initially, JPEG/PNG/WebP, maximum 5 MB).
- Expiry choice (default 14 days; maximum 30 days).
- Preview before submit.

Before submit, show:
- “Your phone number and exact location will not be shown.”
- “Your listing is reviewed before it becomes public.”
- “Do not upload identity documents or images showing private information.”
- A checkbox confirming the member has permission to post the image and has removed sensitive details.

After submit:
- Clear confirmation and status “Awaiting review”.
- Owner can view/edit/close the pending listing.
- A material edit returns an approved listing to pending review.
- Do not promise a publication time until an operational moderation SLA exists.

### 4. My listings
Tabs: Pending review, Published, Resolved/Closed.
Show status and expiry.
Actions depend on state:
- Pending: edit, close.
- Published: edit (returns to review), mark resolved, close.
- Resolved/Closed: view; reopen only through a fresh review flow if policy permits.
- Removed: show a user-safe reason and appeal option; never expose internal moderator notes.

### 5. Contact request
Requester sees a short message composer (up to 500 characters).
Owner receives a private request with Accept / Decline.
On accept, open an in-app conversation/relay thread. Keep the person's phone/email hidden unless both parties explicitly choose to share outside the app.
Add block/report controls and anti-spam limits.
Do not reuse private chat IDs or alter existing chat membership as an implicit side effect.

### 6. Report listing
Reason options: scam/fraud, unsafe or prohibited item, personal information exposed, misleading/duplicate, harassment, other.
Optional details up to 1,000 characters.
Confirmation says report is private and reviewed by the safety team.
Reporter can see only their own report status; listing owner cannot see reporter identity.

## Moderator dashboard

The dashboard is a protected route or separate admin surface. Hiding a button is not security; every read/write is server-authorized.

### Queue
- Pending listings, open reports, hidden items.
- Search by listing ID/title and filter by age/category/type.
- Show only the information needed for review.
- Do not expose unrelated account/profile data.

### Review detail
- Listing content and uploaded image in a private, short-lived access path.
- Safety checklist: personal data, exact location, identity document, suspicious payment request, prohibited/unsafe item, harassment, image rights.
- Actions: Approve, Reject, Hide pending investigation.
- Required internal reason for each action.
- Separate user-visible explanation from internal note.
- Never allow reviewer's own listing.
- Every action is atomic and audited.

### Moderator administration (admin only)
- List active moderators.
- Appoint/revoke with a required reason.
- Display last action and role, not private account data.
- Revocation takes effect on the next server authorization check.
- Moderators cannot access this screen.

## Localization and accessibility

All visible labels and errors must use the existing locale system: Malayalam, English, Arabic, Hindi, Urdu.
- No hardcoded English fallback in Malayalam mode.
- RTL layout for Arabic and Urdu, including form labels, filters, cards, and modal actions.
- Buttons have accessible labels; controls support keyboard and screen readers.
- Confirm destructive actions; preserve draft text on recoverable errors.
- Dates and numbers use locale-aware formatting.

## Feature availability and first-use notice

Before first use, explain:
- What ICHU FIND does.
- What information is public.
- What remains private.
- Why photos are moderated.
- How contact requests work.
- How to report, block, and appeal.
- Expiry and retention behavior.
- No GPS permission is needed.
The notice must be reopenable from Help / Settings.

Do not show “free forever” promises for storage or network use. Explain that data/network charges may apply according to the user's provider.

## Rollout gates

1. Backend tables, RLS, private storage, and moderator authority implemented and tested in an isolated project.
2. Server endpoints/RPCs validated for identity, role, ownership, state transitions, rate limits and audit.
3. Member browse/create/contact/report UI implemented behind a feature flag.
4. Moderator dashboard implemented with server-side authorization.
5. Locale completeness and RTL checks added to CI.
6. Manual Android Chrome/PWA checks and existing chat regression checks pass.
7. Enable for a small test cohort; monitor abuse and moderation workload.
8. Only then consider production rollout.

## Explicit non-goals for v1

- Live location or background tracking.
- Public phone numbers or direct email.
- Payments, deposits, delivery fees or escrow.
- Automated AI approval without human review.
- Public comments or open chat threads on listings.
- Marketplace sales or auctions.
