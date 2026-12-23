const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const app = fs.readFileSync("app.js", "utf8");

function functionSource(name, nextMarker) {
  const start = app.indexOf(name);
  assert.notEqual(start, -1, name + " exists");
  const end = app.indexOf(nextMarker, start);
  assert.notEqual(end, -1, "end marker for " + name + " exists");
  return app.slice(start, end);
}

test("remote video element plays incoming audio during video calls", () => {
  const setup = functionSource("async function setupCallPeer()", "/* CALL HISTORY */");
  assert.match(setup, /const remoteVideo = \$\("remoteCallVideo"\)/);
  assert.match(setup, /remoteVideo\.muted = false/);
  assert.match(setup, /remoteVideo\.volume = 1/);
  assert.match(setup, /remoteVideo\.play\(\)/);
});

test("voice calls retain a separate audible remote audio element", () => {
  const setup = functionSource("async function setupCallPeer()", "/* CALL HISTORY */");
  assert.match(setup, /const remoteAudio = \$\("remoteCallAudio"\)/);
  assert.match(setup, /remoteAudio\.muted = false/);
  assert.match(setup, /remoteAudio\.volume = 1/);
  assert.match(setup, /remoteAudio\.play\(\)/);
});

test("video call UI hides the voice-only audio element, so video itself must not be muted", () => {
  const start = functionSource("async function startCall(mode)", "async function acceptIncomingCall");
  const accept = functionSource("async function acceptIncomingCall", "async function handleCallSignal");
  for (const source of [start, accept]) {
    assert.match(source, /remoteCallAudio[\s\S]*?classList\.toggle\("hidden", mode === "video"\)/);
    assert.match(source, /remoteCallVideo[\s\S]*?classList\.toggle\("hidden", mode !== "video"\)/);
  }
  const setup = functionSource("async function setupCallPeer()", "/* CALL HISTORY */");
  assert.doesNotMatch(setup, /remoteVideo\.muted = true/);
});


test("speaker toggle controls the media element that carries the active call audio", () => {
  const handler = functionSource('document.addEventListener("click", event => {\n  const target = event.target.closest("#callSpeakerBtn', "async function sendCallSignal");
  assert.match(handler, /currentCall\.mode === "video" \? \$\("remoteCallVideo"\) : \$\("remoteCallAudio"\)/);
  assert.match(handler, /audio\.muted = !enabled/);
});
