# ICHU OFFLINE CHAT — Technical Plan

Status: Planning only. No offline transport, local message database, or APK native Bluetooth/Wi-Fi Direct integration has been implemented by this document.

## Goal
Allow nearby ICHU CHAT users to exchange text messages without mobile data or Wi-Fi internet. Messages must remain local until a peer connection is available, then synchronize safely with the normal ICHU CHAT account when internet returns.

## Verified current app baseline
- The repository is a web/PWA app with `index.html`, `app.js`, `style.css`, `manifest.webmanifest`, and `sw.js`.
- The service worker caches the application shell and selected static assets for offline opening.
- The current `app.js` uses Supabase for the online application.
- A static inspection of the current `app.js` found no IndexedDB message store, Bluetooth transport, or Wi-Fi Direct transport.
- The current app therefore has limited offline shell support, not offline peer-to-peer messaging.
- Do not describe the existing app as already supporting offline chat.

## Recommended staged design

### Stage 1 — Offline message outbox (no radio connection yet)
- Add a versioned IndexedDB store for locally composed messages and delivery state.
- Give every message a client-generated UUID, sender account/device identifier, conversation identifier, created timestamp, payload type, and sync state.
- Show clear states: Saved on this device, Waiting for nearby device, Sent to nearby device, Synced online, Failed.
- Preserve messages across app restarts; provide bounded storage and safe cleanup controls.
- When internet returns, sync through a dedicated authenticated endpoint and make the operation idempotent. Do not duplicate messages if a retry occurs.
- Do not silently mark a locally queued message as delivered.

### Stage 2 — Nearby device discovery and direct transfer
- Use a native Android bridge for Bluetooth Low Energy discovery/connection and Wi-Fi Direct where supported by the actual APK container.
- Treat Web Bluetooth as an optional browser capability only; it is not a universal PWA solution and cannot guarantee background operation.
- Wi-Fi Direct requires native Android support; a normal web page/service worker cannot independently create a Wi-Fi Direct group.
- Begin with one-to-one nearby transfer and explicit user action to discover/pair/connect. Do not assume a reliable mesh network or long-range relay.
- Exchange only the minimum message metadata and payload needed. Authenticate peers, encrypt the transport/session, validate message size/type, and reject malformed payloads.
- Add group relay only after direct transfer, deduplication, privacy, battery use, and abuse controls are proven.

### Stage 3 — Safe reconciliation with online chat
- Use the same stable message UUID for local transfer and later online sync.
- Enforce server-side membership/authorization before inserting into an online conversation.
- Deduplicate by message UUID; never trust device timestamps for ordering/security decisions.
- Define conflict handling for deleted messages, blocked users, revoked group membership, and expired content.
- Make sync resumable after connection loss.

## UX requirements
- Add a clearly labelled ICHU OFFLINE entry point and nearby status indicator.
- Explain that nearby transfer requires both devices to have ICHU CHAT open/available and compatible permissions.
- Ask for Bluetooth/Nearby Devices permissions only when the user starts nearby transfer.
- Show the actual connection method and peer identity before sending.
- Provide a STOP/disconnect action and controls to clear locally stored pending messages.
- Never imply that SMS, Bluetooth, or Wi-Fi Direct works at unlimited distance.

## Security and privacy
- Do not expose phone numbers or contact lists during discovery.
- Use explicit user consent for discovery and pairing.
- Encrypt message payloads end-to-end for peer transfer; protect local queued data with platform-appropriate storage protection where available.
- Apply message-size, rate, and storage limits.
- Never execute received content or trust it as instructions.
- Avoid sending messages to blocked users or users who have revoked membership.
- Do not log message bodies or secrets.

## Compatibility boundary
- PWA/web: offline app-shell caching and local draft/outbox storage are feasible; Bluetooth support varies by browser/device and is foreground-limited. Wi-Fi Direct is not a standard browser API.
- Android APK: reliable Bluetooth and Wi-Fi Direct require native Android APIs and a verified bridge in the APK. The repository's web JavaScript alone does not prove that such a bridge exists.
- Website and APK must share the same message model and sync rules, but platform-specific transports must remain isolated behind a transport interface.

## Release gates
1. Identify and inspect the actual Android APK wrapper/native project and confirm it can expose Bluetooth and Wi-Fi Direct APIs.
2. Implement and test IndexedDB outbox and online idempotent sync without changing existing chat/call behavior.
3. Implement one-to-one Bluetooth transfer on supported Android devices; test permission denial, disconnects, duplicate delivery, and app restart.
4. Add Wi-Fi Direct only after a working native bridge is verified.
5. Run security, privacy, battery, and device compatibility tests before enabling the feature for all users.

## Non-regression constraints
- Do not modify existing chat/call flows as part of the initial offline transport work.
- Keep existing Supabase tables and the `clever-task` Edge Function untouched unless a separately reviewed migration is approved.
- No paid SDK, paid relay, provider, or service may be activated without explicit owner approval.
- This document is a design plan only; it does not claim implementation or deployment.
