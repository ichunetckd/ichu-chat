const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const sql = fs.readFileSync(
  "supabase/migrations/20261223000200_fix_remaining_community_rls_scopes.sql",
  "utf8"
);

test("join request policies are scoped to their own community", () => {
  assert.match(sql, /cm\.chat_id\s*=\s*community_join_requests\.chat_id/g);
  assert.match(sql, /s\.chat_id\s*=\s*community_join_requests\.chat_id/);
});

test("moderator visibility is scoped to the requested community", () => {
  assert.match(sql, /cm\.chat_id\s*=\s*community_moderators\.chat_id/);
});

test("community report policies are scoped to the reported community", () => {
  assert.match(sql, /cm\.chat_id\s*=\s*community_reports\.chat_id/g);
  assert.match(sql, /cm\.chat_id\s*=\s*community_reports\.chat_id/);
});

test("migration removes the known self-comparison predicates", () => {
  assert.doesNotMatch(sql, /cm\.chat_id\s*=\s*cm\.chat_id/);
  assert.doesNotMatch(sql, /s\.chat_id\s*=\s*s\.chat_id/);
});
