const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const app = fs.readFileSync("app.js", "utf8");
const apk = fs.readFileSync(".github/workflows/android-apk.yml", "utf8");

test("toast helper never stringifies a Promise into [object Promise]", () => {
  const start = app.indexOf("function note(message)");
  const end = app.indexOf("\nfunction showTab", start);
  assert.notEqual(start, -1, "note() exists");
  assert.notEqual(end, -1, "note() ends before showTab()");
  const note = app.slice(start, end);
  const promiseGuard = note.indexOf('typeof message.then === "function"');
  const stringify = note.indexOf("message = String(message ?? \"\")");
  assert.notEqual(promiseGuard, -1, "thenable guard exists");
  assert.ok(stringify > promiseGuard, "thenable guard runs before string conversion");
  assert.match(note, /Promise\.resolve\(message\)/, "thenable result is handled asynchronously");
});

test("private chat list sorts newest activity first and keeps unread as a tie-breaker", () => {
  const marker = "const latest = latestByChat[c.id]";
  const start = app.indexOf(marker);
  assert.notEqual(start, -1, "private chat row mapping exists");
  const sortStart = app.indexOf(".sort((a, b) => {", start);
  const sortEnd = app.indexOf("}).map(({chat:c", sortStart);
  assert.notEqual(sortStart, -1, "chat sorting exists");
  assert.notEqual(sortEnd, -1, "chat sorting block closes");
  const sort = app.slice(sortStart, sortEnd);
  assert.match(sort, /b\.latest\?\.created_at\s*\|\|\s*0/);
  assert.match(sort, /a\.latest\?\.created_at\s*\|\|\s*0/);
  assert.ok(sort.indexOf("activityOrder") < sort.indexOf("b.unread > 0"),
    "unread badge priority is only a timestamp tie-breaker");
});

test("Android APK signing and publishing are blocked outside main", () => {
  const guard = apk.indexOf("Block APK release workflow outside main");
  const checkout = apk.indexOf("name: Checkout source");
  const publish = apk.indexOf("name: Publish direct APK download");
  assert.notEqual(guard, -1, "release guard exists");
  assert.ok(checkout > guard, "guard runs before checkout and build steps");
  assert.ok(publish > guard, "publish step follows guard");
  assert.match(apk.slice(publish), /if: github\.ref == 'refs\/heads\/main'/,
    "GitHub Release publishing is main-only");
});
