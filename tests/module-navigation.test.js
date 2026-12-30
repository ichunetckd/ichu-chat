const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const html = fs.readFileSync("index.html", "utf8");
const app = fs.readFileSync("app.js", "utf8");
const css = fs.readFileSync("style.css", "utf8");

test("home screen keeps all three top-level ICHU module shortcuts visible", () => {
  for (const name of ["chat", "meet", "live"]) {
    assert.match(html, new RegExp('data-module="' + name + '"'));
  }
  assert.match(html, /id="moduleMainMenu"/);
  assert.match(css, /#moduleMainMenu \\[data-module\\]:not\\(\\.active\\)\\{display:flex!important/);
});

test("module shortcuts open their independent pages and update the main title", () => {
  assert.match(app, /button\\.dataset\\.module === "chat"\\) openChatModuleMenu\\(\\)/);
  assert.match(app, /button\\.dataset\\.module === "meet"\\) openIchuMeetPage\\(\\)/);
  assert.match(app, /button\\.dataset\\.module === "live"\\) openIchuLivePage\\(\\)/);
  assert.match(app, /function openChatModuleMenu\\(\\)/);
  assert.match(app, /moduleBrandTitle/);
  assert.match(html, /id="moduleBrandTitle">ICHU CHAT/);
});

test("module shortcuts remain visible as a vertical tappable list", () => {
  assert.match(css, /#moduleMainMenu\\{display:flex;flex-flow:row wrap;overflow:visible/);
  assert.match(css, /#moduleMainMenu \\[data-module\\]\\{display:flex!important;flex:1 1 190px/);
  assert.match(css, /#moduleMainMenu \\[data-module\\]\\{flex:1 1 100%;width:100%/);
  assert.match(html, /style\\.css\\?v=20261230-modules3/);
});

test("duplicate Meet and Community launch cards are removed from the Chat feed", () => {
  assert.doesNotMatch(html, /id="ichuMeetOpenBtn"/);
  assert.doesNotMatch(html, /id="publicChatBtn"/);
});


test("only the bottom navigation is shown for Chats, Groups, Status and Calls", () => {
  assert.doesNotMatch(html, /class="quick-actions whatsapp-tabs"/);
  assert.match(html, /id="bottomNav"/);
  for (const name of ["chats", "groups", "status", "calls"]) {
    assert.match(html, new RegExp('data-tab="' + name + '"'));
  }
});

test("service worker refreshes executable assets instead of pinning stale cached code", () => {
  const worker = fs.readFileSync("sw.js", "utf8");
  assert.match(worker, /ichu-chat-shell-v12/);
  assert.match(worker, /fetch\(request, \{ cache: "no-cache" \}\)/);
  assert.match(worker, /request\.destination === "script" \|\| request\.destination === "style"/);
});
