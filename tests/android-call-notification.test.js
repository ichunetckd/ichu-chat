const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const manifest = fs.readFileSync("android-app/app/src/main/AndroidManifest.xml", "utf8");
const main = fs.readFileSync("android-app/app/src/main/java/com/ichunetckd/ichuchat/MainActivity.kt", "utf8");
const messaging = fs.readFileSync("android-app/app/src/main/java/com/ichunetckd/ichuchat/IchuFirebaseMessagingService.kt", "utf8");
const gradle = fs.readFileSync("android-app/app/build.gradle.kts", "utf8");
test("incoming calls use a dedicated device-ringtone channel", () => {
  assert.match(manifest, /ichu_calls_ringtone/);
  assert.match(main, /ichu_calls_ringtone/);
  assert.match(main, /TYPE_RINGTONE/);
  assert.match(main, /USAGE_NOTIFICATION_RINGTONE/);
  assert.match(messaging, /ichu_calls_ringtone/);
});
test("older Android versions get a direct ringtone fallback", () => {
  assert.match(messaging, /VERSION_CODES\.O/);
  assert.match(messaging, /notification\.sound = RingtoneManager/);
});
test("release version is advanced", () => {
  assert.match(gradle, /versionCode = 14/);
  assert.match(gradle, /versionName = "1\.0\.13"/);
});
