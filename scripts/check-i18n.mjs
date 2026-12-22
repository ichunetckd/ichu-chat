import fs from "node:fs";
import assert from "node:assert/strict";

const app = fs.readFileSync("app.js", "utf8");
const html = fs.readFileSync("index.html", "utf8");

function matchingBrace(source, open) {
  let depth = 0, quote = null, escaped = false;
  for (let i = open; i < source.length; i++) {
    const c = source[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "\`") quote = c;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return i;
  }
  return -1;
}
function objectBody(anchor, source = app) {
  const at = source.indexOf(anchor);
  assert.notEqual(at, -1, "Missing " + anchor);
  const open = source.indexOf("{", at);
  const close = matchingBrace(source, open);
  assert.ok(close > open, "Unclosed object: " + anchor);
  return source.slice(open + 1, close);
}
function localeKeys(body, locale) {
  const match = new RegExp("\\b" + locale + "\\s*:\\s*\\{").exec(body);
  assert.ok(match, "Missing locale " + locale);
  const open = body.indexOf("{", match.index);
  const close = matchingBrace(body, open);
  assert.ok(close > open, "Unclosed locale " + locale);
  return new Set([...body.slice(open + 1, close).matchAll(/(?:^|,)\s*([A-Za-z_$][\w$]*)\s*:/g)].map(m => m[1]));
}
const htmlKeys = new Set([...html.matchAll(/data-i18n(?:-placeholder)?="([^"]+)"/g)].map(m => m[1]));
assert.ok(htmlKeys.size > 0, "No translation keys found in index.html");
const primary = objectBody("const languageText = {");
const fallback = objectBody("const languageFallbackText = {");
const languages = ["ml", "en", "ar", "hi", "ur"];

function assignedLocaleKeys(language) {
  const keys = new Set();
  const pattern = /Object\\.assign\\(languageText\\.(ml|en|ar|hi|ur)\\s*,\\s*\\{/g;
  for (const match of app.matchAll(pattern)) {
    if (match[1] !== language) continue;
    const open = app.indexOf("{", match.index);
    const close = matchingBrace(app, open);
    assert.ok(close > open, "Unclosed supplemental translation object for " + language);
    const body = app.slice(open + 1, close);
    for (const key of body.matchAll(/(?:^|,)\\s*([A-Za-z_$][\\w$]*)\\s*:/g)) {
      keys.add(key[1]);
    }
  }
  return keys;
}

for (const language of languages) {
  const keys = localeKeys(primary, language);
  const supplemental = localeKeys(fallback, language);
  const assigned = assignedLocaleKeys(language);
  for (const key of htmlKeys) {
    assert.ok(keys.has(key) || supplemental.has(key) || assigned.has(key),
      "Missing native " + language + " translation for data-i18n key: " + key);
  }
}
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
const duplicates = ids.filter((id, i) => ids.indexOf(id) !== i);
assert.deepEqual([...new Set(duplicates)], [], "Duplicate HTML IDs found");
console.log("PASS: " + htmlKeys.size + " UI translation keys have native locale entries for ml/en/ar/hi/ur; " + ids.length + " HTML IDs are unique.");
