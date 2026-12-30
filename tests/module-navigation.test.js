const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const html = fs.readFileSync("index.html", "utf8");
const app = fs.readFileSync("app.js", "utf8");
const css = fs.readFileSync("style.css", "utf8");

test("Chat, Meet and Live shortcuts are all present", () => {
  for (const name of ["chat", "meet", "live"]) {
    assert.ok(html.includes('data-module="' + name + '"'), name + " shortcut missing");
  }
  assert.ok(html.includes('id="moduleMainMenu"'));
});

test("each shortcut opens its matching independent page", () => {
  assert.ok(app.includes('button.dataset.module === "chat") openChatModuleMenu()'));
  assert.ok(app.includes('button.dataset.module === "meet") openIchuMeetPage()'));
  assert.ok(app.includes('button.dataset.module === "live") openIchuLivePage()'));
});

test("the shared top header title changes with the selected module", () => {
  assert.ok(html.includes('id="moduleBrandTitle">ICHU CHAT'));
  assert.ok(app.includes('const heading = $("moduleBrandTitle")'));
  assert.ok(app.includes('heading.textContent = title'));
});

test("all module shortcuts stay visible and are tappable on mobile", () => {
  assert.ok(css.includes('#moduleMainMenu [data-module]{display:flex!important;'));
  assert.ok(css.includes('#moduleMainMenu{display:flex;flex-flow:row wrap;overflow:visible;'));
  assert.ok(css.includes('#moduleMainMenu [data-module]{flex:1 1 100%;width:100%;'));
  assert.ok(html.includes('style.css?v=20261230-modules3'));
});

test("Chat keeps only the existing bottom navigation for its four tabs", () => {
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
