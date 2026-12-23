const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const sql = fs.readFileSync(
  "supabase/migrations/20261223000300_scope_message_reactions_to_visible_messages.sql",
  "utf8"
);

test("reaction reads are limited by message visibility", () => {
  assert.match(sql, /create policy "Read reactions"[\s\S]*?using\s*\([\s\S]*?m\.id\s*=\s*message_reactions\.message_id/);
});

test("users can add reactions only to visible messages and as themselves", () => {
  assert.match(sql, /create policy "Add own reactions"[\s\S]*?user_id\s*=\s*\(select auth\.uid\(\)\)/);
  assert.match(sql, /create policy "Add own reactions"[\s\S]*?m\.id\s*=\s*message_reactions\.message_id/);
});

test("users can delete only their own reactions on visible messages", () => {
  assert.match(sql, /create policy "Delete own reactions"[\s\S]*?user_id\s*=\s*\(select auth\.uid\(\)\)/);
  assert.match(sql, /create policy "Delete own reactions"[\s\S]*?m\.id\s*=\s*message_reactions\.message_id/);
});
