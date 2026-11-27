import assert from "node:assert/strict";
import test from "node:test";
import { enterToSendKey, isSendShortcut, parseEnterToSend, setEnterToSend } from "../lib/chat-preferences.ts";

test("Enter-to-send defaults on and stores explicit changes", (t) => {
  for (const value of [null, "true", "invalid", false]) assert.equal(parseEnterToSend(value), true);
  const storage = new Map();
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, "localStorage", descriptor);
    else delete globalThis.localStorage;
  });
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    setItem: (key, value) => storage.set(key, value),
  } });
  setEnterToSend(false);
  assert.equal(parseEnterToSend(storage.get(enterToSendKey)), false);
  setEnterToSend(true);
  assert.equal(parseEnterToSend(storage.get(enterToSendKey)), true);
});

test("the composer shortcut respects line breaks and IME", () => {
  const enter = { key: "Enter", shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, isComposing: false };
  assert.equal(isSendShortcut(enter, true), true);
  assert.equal(isSendShortcut(enter, false), false);
  assert.equal(isSendShortcut({ ...enter, ctrlKey: true }, false), true);
  assert.equal(isSendShortcut({ ...enter, metaKey: true }, false), true);
  assert.equal(isSendShortcut({ ...enter, shiftKey: true }, true), false);
  assert.equal(isSendShortcut({ ...enter, isComposing: true }, true), false);
});
