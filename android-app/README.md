# ICHU CHAT Android App

This Android wrapper packages the current ICHU CHAT website as local WebView assets.

## Build and release

- Pull-request validation builds an **unsigned debug APK** without release-signing secrets.
- The release workflow builds a **permanently signed release APK** only from the `main` branch.
- Release signing credentials are stored only as GitHub Actions secrets; never add a keystore or passwords to the repository.

## Device permissions

- Contacts: used to match saved phone numbers with ICHU CHAT member accounts.
- Microphone and camera: used by voice and video calls.
- Notifications: used for incoming message and call alerts.

The app reads contact names on the device. Only phone-number variants are sent in Supabase profile lookups to find matching ICHU CHAT accounts. Device-level behavior still requires testing on a physical Android phone.
