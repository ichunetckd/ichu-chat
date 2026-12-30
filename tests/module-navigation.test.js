const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const html = fs.readFileSync("index.html", "utf8");
const app = fs.readFileSync("app.js", "utf8");
const css = fs.readFileSync("style.css", "utf8");

test("the shared top header title changes with the selected module", () => {
  assert.ok(html.includes('id="moduleBrandTitle">ICHU CHAT'));
  assert.ok(app.includes('const heading = $("moduleBrandTitle")'));
  assert.ok(app.includes('heading.textContent = title'));
});

test("Main page has no three module shortcut cards; bottom tabs remain", () => {
  assert.ok(!html.includes('id="moduleMainMenu"'));
  for (const name of ["chat", "meet", "live"]) assert.ok(!html.includes('data-module="' + name + '"'));
  assert.ok(html.includes('id="bottomNav"'));
  for (const name of ["chats", "groups", "status", "calls"]) {
    assert.ok(html.includes('data-tab="' + name + '"'), name + " bottom tab missing");
  }
});

test("service worker refreshes executable assets instead of pinning stale cached code", () => {
  const worker = fs.readFileSync("sw.js", "utf8");
  assert.match(worker, /ichu-chat-shell-v12/);
  assert.match(worker, /fetch\(request, \{ cache: "no-cache" \}\)/);
  assert.match(worker, /request\.destination === "script" \|\| request\.destination === "style"/);
});
