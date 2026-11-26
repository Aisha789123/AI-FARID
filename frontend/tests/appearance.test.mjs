import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { appearanceBootstrap, appearanceKey, appearanceStyleId, appearanceStyles, applyTheme, changedTheme, readTheme, saveTheme } from "../lib/appearance.ts";

test("appearance defaults to system and restores only valid saved preferences", () => {
  for (const badValue of [null, "", "Dark", "blue"]) {
    assert.equal(readTheme({ getItem: () => badValue }), "system");
  }
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  saveTheme(storage, "dark");
  assert.equal(values.get(appearanceKey), "dark");
  assert.equal(readTheme(storage), "dark");
});

test("unavailable storage is safe", () => {
  const unavailable = () => { throw new Error("Storage disabled"); };
  assert.equal(readTheme({ getItem: unavailable }), "system");
  assert.doesNotThrow(() => saveTheme({ setItem: unavailable }, "light"));
});

test("explicit Light disables the whole dark palette even on a dark system", () => {
  const rule = { media: { mediaText: "(prefers-color-scheme: dark)" } };
  applyTheme(rule, "light");
  assert.equal(rule.media.mediaText, "not all");
});

test("explicit Dark enables the whole dark palette even on a light system", () => {
  const rule = { media: { mediaText: "(prefers-color-scheme: dark)" } };
  applyTheme(rule, "dark");
  assert.equal(rule.media.mediaText, "all");
  assert.match(appearanceStyles, /color-scheme: dark;\s+--logo-invert: 1;[\s\S]*--background: #0a0a0a;/);
  applyTheme(rule, "system");
  assert.equal(rule.media.mediaText, "(prefers-color-scheme: dark)");
});

test("appearance storage events sync updates, resets and invalid values across tabs", () => {
  assert.equal(changedTheme({ key: appearanceKey, newValue: "light" }), "light");
  assert.equal(changedTheme({ key: appearanceKey, newValue: "invalid" }), "system");
  assert.equal(changedTheme({ key: null, newValue: null }), "system");
  assert.equal(changedTheme({ key: "ai-farid:chats", newValue: "dark" }), undefined);
});

test("the early theme script applies the same override as the interactive selector", () => {
  for (const preference of ["light", "dark", "system"]) {
    const early = { media: { mediaText: "(prefers-color-scheme: dark)" } };
    const interactive = { media: { mediaText: "" } };
    runInNewContext(appearanceBootstrap, {
      localStorage: { getItem: (key) => key === appearanceKey ? preference : null },
      document: { getElementById: (id) => id === appearanceStyleId ? { sheet: { cssRules: [early] } } : null },
    });
    applyTheme(interactive, preference);
    assert.deepEqual(early, interactive);
  }
});
