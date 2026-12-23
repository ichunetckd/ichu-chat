const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const sql = fs.readFileSync(
  "supabase/migrations/20261223000100_fix_community_policy_chat_scope.sql",
  "utf8"
);

test("open-community join policy is scoped to the requested chat", () => {
  assert.match(sql, /s\.chat_id\s*=\s*chat_members\.chat_id/);
  assert.match(sql, /s\.join_mode\s*=\s*'open'/);
});

test("approved moderator join policy is scoped to the requested chat", () => {
  assert.match(sql, /cm\.chat_id\s*=\s*chat_members\.chat_id/);
  assert.match(sql, /r\.chat_id\s*=\s*chat_members\.chat_id/);
  assert.match(sql, /r\.user_id\s*=\s*chat_members\.user_id/);
  assert.match(sql, /r\.status\s*=\s*'approved'/);
});

test("message moderation policy is scoped to the message chat", () => {
  assert.match(sql, /cm\.chat_id\s*=\s*messages\.chat_id/);
  assert.match(sql, /c\.id\s*=\s*messages\.chat_id/);
  assert.doesNotMatch(sql, /cm\.chat_id\s*=\s*cm\.chat_id/);
  assert.doesNotMatch(sql, /s\.chat_id\s*=\s*s\.chat_id/);
});
