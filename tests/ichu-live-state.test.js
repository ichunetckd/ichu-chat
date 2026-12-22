"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createInitialState, reduce, isCurrentRequest } = require("../ichu-live-state.js");

test("starts with no fabricated posts or activity", () => {
  const state = createInitialState("user-a");
  assert.equal(state.status, "idle");
  assert.deepEqual(state.posts, []);
  assert.equal(state.cursor, null);
  assert.equal(state.accountId, "user-a");
});

test("ignores stale feed responses after a newer request starts", () => {
  let state = createInitialState("user-a");
  state = reduce(state, { type: "LOAD_STARTED", requestId: "new" });
  const before = state;
  state = reduce(state, { type: "LOAD_SUCCEEDED", requestId: "old", posts: [{ id: "p-old" }] });
  assert.equal(state, before);
  assert.equal(isCurrentRequest(state, "new"), true);
});

test("loads only server-returned posts and handles empty state", () => {
  let state = createInitialState("user-a");
  state = reduce(state, { type: "LOAD_STARTED", requestId: "r1" });
  state = reduce(state, { type: "LOAD_SUCCEEDED", requestId: "r1", posts: [], cursor: null, hasMore: false });
  assert.equal(state.status, "empty");
  assert.deepEqual(state.posts, []);
  assert.equal(state.hasMore, false);
});

test("deduplicates posts when loading another page", () => {
  let state = createInitialState("user-a");
  state = reduce(state, { type: "LOAD_STARTED", requestId: "r1" });
  state = reduce(state, { type: "LOAD_SUCCEEDED", requestId: "r1", posts: [{ id: "p1" }, { id: "p2" }], cursor: "c1", hasMore: true });
  state = reduce(state, { type: "LOAD_MORE_STARTED", requestId: "r2" });
  state = reduce(state, { type: "LOAD_MORE_SUCCEEDED", requestId: "r2", posts: [{ id: "p2" }, { id: "p3" }], cursor: null, hasMore: false });
  assert.deepEqual(state.posts.map(post => post.id), ["p1", "p2", "p3"]);
  assert.equal(state.status, "ready");
});

test("failed refresh preserves already loaded content", () => {
  let state = createInitialState("user-a");
  state = reduce(state, { type: "LOAD_STARTED", requestId: "r1" });
  state = reduce(state, { type: "LOAD_SUCCEEDED", requestId: "r1", posts: [{ id: "p1" }], hasMore: false });
  state = reduce(state, { type: "LOAD_STARTED", requestId: "r2" });
  state = reduce(state, { type: "LOAD_FAILED", requestId: "r2", code: "TEMPORARY_FAILURE" });
  assert.equal(state.status, "ready");
  assert.deepEqual(state.posts.map(post => post.id), ["p1"]);
  assert.equal(state.errorCode, "TEMPORARY_FAILURE");
});

test("create action never inserts optimistic or unconfirmed posts", () => {
  let state = createInitialState("user-a");
  state = reduce(state, { type: "CREATE_STARTED" });
  assert.deepEqual(state.posts, []);
  state = reduce(state, { type: "CREATE_UNCONFIRMED", code: "TEMPORARY_FAILURE" });
  assert.deepEqual(state.posts, []);
  assert.equal(state.submitting, false);
});

test("adds a post only after server confirmation", () => {
  let state = createInitialState("user-a");
  state = reduce(state, { type: "CREATE_STARTED" });
  state = reduce(state, { type: "CREATE_CONFIRMED", post: { id: "server-post" } });
  assert.deepEqual(state.posts.map(post => post.id), ["server-post"]);
  assert.equal(state.submitting, false);
});

test("account switch clears prior account posts, cursor, filters and errors", () => {
  let state = createInitialState("user-a");
  state = reduce(state, { type: "LOAD_STARTED", requestId: "r1" });
  state = reduce(state, { type: "LOAD_SUCCEEDED", requestId: "r1", posts: [{ id: "private-cache-a" }], cursor: "cursor-a", hasMore: true });
  state = reduce(state, { type: "ACCOUNT_CHANGED", accountId: "user-b" });
  assert.equal(state.accountId, "user-b");
  assert.deepEqual(state.posts, []);
  assert.equal(state.cursor, null);
  assert.equal(state.status, "idle");
});
