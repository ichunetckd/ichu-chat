(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.ICHULiveState = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const EMPTY_FILTERS = Object.freeze({ country: "world", language: "all" });

  function createInitialState(accountId = null) {
    return {
      accountId,
      status: "idle",
      posts: [],
      cursor: null,
      filters: { ...EMPTY_FILTERS },
      requestId: null,
      errorCode: null,
      hasMore: true,
      submitting: false
    };
  }

  function uniquePosts(existing, incoming) {
    const seen = new Set();
    const result = [];
    for (const post of [...existing, ...incoming]) {
      if (!post || typeof post.id !== "string" || !post.id || seen.has(post.id)) continue;
      seen.add(post.id);
      result.push(post);
    }
    return result;
  }

  function reduce(state, action) {
    if (!state || !action || typeof action.type !== "string") return state;
    switch (action.type) {
      case "ACCOUNT_CHANGED":
        return createInitialState(action.accountId || null);
      case "FILTERS_CHANGED":
        return {
          ...state,
          status: "loading",
          posts: [],
          cursor: null,
          filters: { ...state.filters, ...action.filters },
          requestId: action.requestId || null,
          errorCode: null,
          hasMore: true
        };
      case "LOAD_STARTED":
        return {
          ...state,
          status: state.posts.length ? "refreshing" : "loading",
          requestId: action.requestId,
          errorCode: null
        };
      case "LOAD_SUCCEEDED":
        if (action.requestId !== state.requestId) return state;
        return {
          ...state,
          status: action.posts && action.posts.length ? "ready" : "empty",
          posts: uniquePosts([], action.posts || []),
          cursor: action.cursor || null,
          hasMore: Boolean(action.hasMore),
          errorCode: null,
          requestId: null
        };
      case "LOAD_FAILED":
        if (action.requestId !== state.requestId) return state;
        return {
          ...state,
          status: state.posts.length ? "ready" : "error",
          errorCode: action.code || "TEMPORARY_FAILURE",
          requestId: null
        };
      case "LOAD_MORE_STARTED":
        if (!state.hasMore || state.status === "loading_more") return state;
        return { ...state, status: "loading_more", requestId: action.requestId, errorCode: null };
      case "LOAD_MORE_SUCCEEDED":
        if (action.requestId !== state.requestId) return state;
        return {
          ...state,
          status: state.posts.length ? "ready" : "empty",
          posts: uniquePosts(state.posts, action.posts || []),
          cursor: action.cursor || null,
          hasMore: Boolean(action.hasMore),
          requestId: null,
          errorCode: null
        };
      case "LOAD_MORE_FAILED":
        if (action.requestId !== state.requestId) return state;
        return { ...state, status: state.posts.length ? "ready" : "error", requestId: null, errorCode: action.code || "TEMPORARY_FAILURE" };
      case "CREATE_STARTED":
        return { ...state, submitting: true, errorCode: null };
      case "CREATE_CONFIRMED":
        if (!action.post || typeof action.post.id !== "string") return { ...state, submitting: false, errorCode: "INVALID_RESPONSE" };
        return { ...state, posts: uniquePosts([action.post], state.posts), status: "ready", submitting: false, errorCode: null };
      case "CREATE_UNCONFIRMED":
        return { ...state, submitting: false, errorCode: action.code || "TEMPORARY_FAILURE" };
      case "POST_DELETED_CONFIRMED":
        return { ...state, posts: state.posts.filter(post => post.id !== action.postId) };
      case "POST_FILTERED_CONFIRMED":
        return { ...state, posts: state.posts.filter(post => post.id !== action.postId) };
      default:
        return state;
    }
  }

  function isCurrentRequest(state, requestId) {
    return Boolean(state && requestId && state.requestId === requestId);
  }

  return Object.freeze({ createInitialState, reduce, isCurrentRequest });
});
