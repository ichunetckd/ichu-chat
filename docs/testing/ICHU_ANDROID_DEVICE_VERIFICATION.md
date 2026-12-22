# ICHU CHAT — Manual Device Verification Checklist

This checklist covers checks that GitHub CI cannot prove. Run it on a physical Android phone after installing the candidate APK/PWA. Use two separate ICHU CHAT accounts and, for call tests, two phones on different networks where possible.

## Before testing

- [ ] Install the candidate build and record its version.
- [ ] Sign in with a test account; confirm existing chats and profile load.
- [ ] Keep a second account signed in on another device.
- [ ] Confirm camera, microphone, contacts, and notification permissions are requested only when needed.
- [ ] Do not use real private conversations or personal contact lists for test data.

## Core chat

- [ ] Send a text message from device A to B; verify it appears once and in the correct chat.
- [ ] Send a reply, edit a message, delete a message, and add/remove a reaction.
- [ ] Send several messages in different chats; verify the most recently active chat moves to the top.
- [ ] Verify unread badges remain visible without overriding newest-activity ordering.
- [ ] Paste a long message; verify the composer expands, remains usable, and does not hide the send control.
- [ ] Test Enter to send and Shift+Enter for a newline.
- [ ] Switch chats while a message is sending; verify the other chat's draft is not cleared.

## Community

- [ ] Open ICHU COMMUNITY without joining; verify the choice screen is clear.
- [ ] Join and open the public chat; send a test post.
- [ ] Confirm no literal `[object Promise]` appears in any toast, message, or status.
- [ ] Confirm pending/moderation copy is accurate and unapproved content is not shown as published.
- [ ] Test the worldwide audience and each available country/language/place filter.
- [ ] Leave the community; confirm private chats remain available.

## Media, status, and sharing

- [ ] Send and receive an image, video, document, and voice message.
- [ ] Open the gallery and camera picker; preview media before sending.
- [ ] Publish a text status and a photo status; verify expiry/visibility behavior.
- [ ] From another Android app, use Share → ICHU CHAT; choose a chat and confirm the shared text/file arrives once.
- [ ] Share a message outward using Android's share sheet; verify cancel does not report a false success.
- [ ] Try a file larger than the app limit; verify it is rejected with a clear message.

## Calls and notifications

- [ ] Place a voice call between the two devices; verify both sides can hear each other.
- [ ] Test mute/unmute and speaker/earpiece/headset switching.
- [ ] Place a video call; verify camera permission, local/remote video, and camera switching if available.
- [ ] Receive a call while the app is backgrounded and while the screen is locked.
- [ ] Verify incoming ringtone starts once and stops on answer, reject, timeout, or call end.
- [ ] Send a message while the app is backgrounded; verify notification opens the correct chat.
- [ ] Deny notification permission; verify the app remains usable and explains the limitation.

## Offline, language, and layout

- [ ] Turn on airplane mode; open a previously loaded chat and verify cached messages are readable.
- [ ] Send a text while offline; reconnect and verify it is delivered once.
- [ ] Switch among Malayalam, English, Arabic, Hindi, and Urdu; verify labels are translated consistently.
- [ ] Verify Arabic/Urdu right-to-left layout and that icons/buttons remain reachable.
- [ ] Rotate or resize where supported; verify the composer, dialogs, and bottom navigation remain usable.
- [ ] Force-close and reopen the app; verify sign-in/session restoration and pending notification/share handling.

## Record results

For each failed item, record: device model, Android version, app version, exact steps, expected result, actual result, and a screenshot or short screen recording with private information hidden.

**Do not mark the release ready solely because CI passes.** Calls, notifications, Android share intents, camera/gallery access, offline delivery, and permission flows require real-device verification. Production Community RLS/security release gates are separate and must pass in an isolated database before enabling backend writes or merging security-sensitive changes.
