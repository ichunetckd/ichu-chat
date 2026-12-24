const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const html = fs.readFileSync("index.html", "utf8");
const app = fs.readFileSync("app.js", "utf8");
const css = fs.readFileSync("style.css", "utf8");

test("home screen has three separate top-level ICHU module menus", () => {
  for (const name of ["chat", "meet", "community"]) {
    assert.match(html, new RegExp('data-module="' + name + '"'));
  }
  assert.match(html, /id="moduleMainMenu"/);
});

test("module menu routes to existing independent module screens", () => {
  assert.match(app, /button\.dataset\.module === "meet"\) openIchuMeetPage\(\)/);
  assert.match(app, /button\.dataset\.module === "community"\) openCommunityPage\(\)/);
  assert.match(app, /function openChatModuleMenu\(\)/);
});

test("module menu supports horizontal swipe and snap on mobile", () => {
  assert.match(css, /\.module-main-menu[\s\S]*?overflow-x:auto/);
  assert.match(css, /scroll-snap-type:x mandatory/);
  assert.match(css, /-webkit-overflow-scrolling:touch/);
  assert.match(css, /\.module-menu-item\{flex-basis:72%/);
});

test("duplicate Meet and Community launch cards are removed from the Chat feed", () => {
  assert.doesNotMatch(html, /id="ichuMeetOpenBtn"/);
  assert.doesNotMatch(html, /id="publicChatBtn"/);
});
