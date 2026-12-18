# ICHU SMS BROADCAST — Technical Plan

Status: Design only. Not deployed. No SMS provider configured. No SMS can be sent by this feature yet.

## Product behaviour
- A group owner creates an SMS Broadcast group.
- A member joins only after an explicit, verified opt-in.
- A sender submits one message to the group's assigned inbound number/keyword.
- The backend validates the sender, group, message length, rate limits, consent state and abuse controls.
- The backend queues one individual outbound SMS per opted-in recipient. Recipient phone numbers are never exposed to other members.
- STOP immediately suppresses future sends; HELP explains the service. Re-joining requires a fresh opt-in.
- Record per-recipient provider message ID, queued/sent/delivered/failed status and timestamps. Do not claim delivery without a provider delivery receipt.

## Proposed architecture (isolated from existing chat)
1. Supabase tables: sms_broadcast_groups, sms_broadcast_members, sms_broadcast_inbound, sms_broadcast_campaigns, sms_broadcast_deliveries, sms_broadcast_suppressions.
2. RLS: members can read only their own membership and delivery history; group owners can manage group settings; service role only for provider webhooks and queue processing.
3. Provider webhook: verify signature/authentication, deduplicate provider event IDs, validate inbound number/keyword, normalize phone numbers, then persist inbound event.
4. Queue worker: enforce per-group and per-sender limits; batch recipients; send individual messages; retry only transient failures with bounded attempts.
5. Secrets: provider API keys and webhook secrets stored only as server-side secrets. Never put credentials in index.html or app.js.
6. Existing ICHU CHAT tables, auth, calls and the clever-task Edge Function must remain untouched.

## Consent, privacy and abuse prevention
- Explicit opt-in with timestamp, group, purpose and consent source.
- STOP/suppression list checked immediately before every send.
- No unsolicited imports or automatic enrolment from phone contacts.
- Rate limits, message length limits, duplicate detection, spam reporting, sender suspension and audit logs.
- Keep recipients' numbers private; never include a recipient list in outbound messages.
- Obtain legal/provider review for Indian TCCCPR/TRAI and DLT obligations before production traffic. Register applicable Principal Entity, header, templates and consent artefacts.

## Cost and provider gate
- Inbound long-code provider advertising must be confirmed in writing for India, including number ownership, inbound SMS availability, webhook support, limits, expiry and fees.
- Inbound SMS being free does not make outbound SMS free.
- Current public 2Factor pricing advertises free test credits and paid outbound SMS (pricing page shows rates from ₹0.15/SMS, exclusive of 18% GST); production rates and terms must be confirmed before selection.
- No wallet top-up, paid plan, paid number, provider account activation or production sending without explicit owner approval.
- Sponsor/ad revenue may subsidize messages only after a real sponsor contract and budget cap exist. Never promise unlimited free SMS.

## Release gates
- Gate 1: provider confirms inbound number/webhook terms in writing.
- Gate 2: legal/DLT and consent requirements reviewed.
- Gate 3: sandbox-only integration with test numbers and hard zero-spend safeguards.
- Gate 4: security/RLS/webhook/idempotency/rate-limit tests pass.
- Gate 5: owner approves any paid spend and production activation.

## Current implementation state
- The existing settings SMS composer only opens the phone's native SMS app for a user-confirmed send.
- There is no SMS Broadcast UI, inbound webhook, recipient fan-out worker, provider credential, or live delivery status in the current app.
