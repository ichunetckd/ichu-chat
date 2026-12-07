# ICHU CHAT Android App

This Android wrapper packages the current ICHU CHAT website as local WebView assets.

## Build

The GitHub Actions workflow `.github/workflows/android-apk.yml` builds a debug APK and uploads it as the `ichu-chat-android-debug-apk` artifact.

## Device permissions

- Contacts: used to match saved phone numbers with ICHU CHAT member accounts.
- Microphone and camera: used by voice and video calls.

The app reads contact names on the device. Only phone-number variants are sent in Supabase profile lookups to find matching ICHU CHAT accounts.
