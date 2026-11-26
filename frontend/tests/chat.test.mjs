// Offline tests for streamMessage() and the saved chats, with a fake fetch and a fake localStorage.
// Uses Node's own test runner and TypeScript support, no extra packages.
// Run from the frontend folder: node --test tests/chat.test.mjs

import assert from "node:assert/strict";
import { test } from "node:test";
import { streamMessage } from "../lib/api.ts";

const encoder = new TextEncoder();
const question = [{ role: "user", content: "Hallo" }];

// A fake backend that sends the given chunks (strings or bytes) as the response body.
function serve(...chunks) {
  globalThis.fetch = async (url, init) => {
    serve.request = { url, body: JSON.parse(init.body) };
    const body = new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(typeof chunk === "string" ? encoder.encode(chunk) : chunk);
        controller.close();
      },
    });
    return new Response(body, { headers: { "Content-Type": "application/x-ndjson" } });
  };
}

const lines = (...items) => items.map((item) => JSON.stringify(item) + "\n").join("");
const context = { context_messages: 1, context_shortened: false };

async function read(signal = new AbortController().signal) {
  const pieces = [];
  const result = await streamMessage(question, signal, (text) => pieces.push(text));
  return { result, text: pieces.join("") };
}

test("complete reply", async () => {
  serve(lines(context, { text: "Hallo" }, { text: ", hoe gaat het?" }, { done: true, truncated: false }));
  const { result, text } = await read();
  assert.equal(text, "Hallo, hoe gaat het?");
  assert.deepEqual(result, { context: { messages: 1, shortened: false }, truncated: false });
  assert.deepEqual(serve.request.body, { messages: question });
  assert.match(serve.request.url, /\/chat\/stream$/);
});

test("reply cut off at the length limit", async () => {
  serve(lines(context, { text: "Een lang antwoord" }, { done: true, truncated: true }));
  const { result, text } = await read();
  assert.equal(text, "Een lang antwoord");
  assert.equal(result.truncated, true);
});

test("done line of an older backend, without truncated", async () => {
  serve(lines(context, { text: "Hoi" }, { done: true }));
  assert.equal((await read()).result.truncated, false);
});

test("invalid truncated values count as complete", async () => {
  for (const value of ["true", 1, null, {}]) {
    serve(lines(context, { text: "Hoi" }, { done: true, truncated: value }));
    assert.equal((await read()).result.truncated, false, String(value));
  }
});

test("context metadata", async () => {
  serve(lines({ context_messages: 3, context_shortened: true }, { text: "Hoi" }, { done: true, truncated: true }));
  assert.deepEqual((await read()).result, { context: { messages: 3, shortened: true }, truncated: true });
});

test("lines split over chunks", async () => {
  const all = lines(context, { text: "Hallo" }, { text: " daar" }, { done: true, truncated: true });
  serve(...all.match(/.{1,7}/gs));
  const { result, text } = await read();
  assert.equal(text, "Hallo daar");
  assert.equal(result.truncated, true);
});

test("characters split over chunks", async () => {
  const bytes = encoder.encode(lines(context, { text: "é سلام 😀" }, { done: true }));
  serve(...Array.from(bytes, (byte) => Uint8Array.of(byte)));
  assert.equal((await read()).text, "é سلام 😀");
});

test("stream without a done line is an error", async () => {
  serve(lines(context, { text: "Halverwege" }));
  await assert.rejects(read(), /connection to the A.I. FARID server was lost/);
});

test("error line", async () => {
  serve(lines(context, { text: "Hoi" }, { error: "The AI model returned an error. Please try again." }));
  await assert.rejects(read(), /returned an error/);
});

test("HTTP error with a backend message", async () => {
  globalThis.fetch = async () => Response.json({ detail: "Your message is too long." }, { status: 413 });
  await assert.rejects(read(), /Your message is too long/);
});

test("stop while the reply streams in", async () => {
  const controller = new AbortController();
  globalThis.fetch = async (url, init) => {
    const body = new ReadableStream({
      start(stream) {
        stream.enqueue(encoder.encode(lines(context, { text: "Deel" })));
        init.signal.addEventListener("abort", () => stream.error(init.signal.reason));
      },
    });
    return new Response(body);
  };
  const pieces = [];
  const reply = streamMessage(question, controller.signal, (text) => {
    pieces.push(text);
    controller.abort("stopped by user");
  });
  await assert.rejects(reply, (error) => error === "stopped by user");
  assert.deepEqual(pieces, ["Deel"]);
});

test("cancel before the response", async () => {
  const controller = new AbortController();
  controller.abort();
  globalThis.fetch = async (url, init) => {
    throw init.signal.reason;
  };
  await assert.rejects(read(controller.signal), (error) => error.name === "AbortError");
});

// ---------- saved chats ----------

const key = "ai-farid:chats";
let storage;
Object.defineProperty(globalThis, "localStorage", { configurable: true, get: () => storage });

function fakeStorage(chats) {
  const items = new Map([[key, JSON.stringify(chats)]]);
  return {
    getItem: (name) => items.get(name) ?? null,
    setItem: (name, value) => items.set(name, value),
    removeItem: (name) => items.delete(name),
  };
}

// Each import is a fresh module, so the chats are read from storage again.
let imports = 0;
const loadChats = () => import(`../lib/chats.ts?${++imports}`);

const chat = (id, ...messages) => ({ id, title: `Chat ${id}`, updatedAt: 1700000000000, messages });
const ask = { role: "user", text: "Vraag" };

test("old and new saved messages stay valid, invalid ones are left out", async () => {
  const valid = [
    chat("old", ask, { role: "assistant", text: "Antwoord" }),
    chat("stopped", ask, { role: "assistant", text: "Half", stopped: true }),
    chat("cut", ask, { role: "assistant", text: "Lang", truncated: true }),
    chat("complete", ask, { role: "assistant", text: "Klaar", truncated: false }),
    chat("both", ask, { role: "assistant", text: "Beide", stopped: true, truncated: true }),
  ];
  const invalid = [
    chat("text-flag", ask, { role: "assistant", text: "x", truncated: "yes" }),
    chat("number-flag", ask, { role: "assistant", text: "x", truncated: 1 }),
  ];
  storage = fakeStorage([...valid, ...invalid]);
  const { renameChat } = await loadChats();

  // Any change saves the chats as they were loaded.
  renameChat("old", "Oud gesprek");
  const saved = JSON.parse(storage.getItem(key));
  assert.deepEqual(
    saved.map((chat) => chat.id),
    valid.map((chat) => chat.id),
  );
  assert.deepEqual(saved[0], { ...valid[0], title: "Oud gesprek" });
  assert.deepEqual(saved.slice(1), valid.slice(1));
});

test("a reply that was cut off is saved with its status", async () => {
  storage = fakeStorage([chat("a", ask)]);
  const { addMessage } = await loadChats();
  addMessage("a", { role: "assistant", text: "Een lang antwoord", truncated: true });
  const saved = JSON.parse(storage.getItem(key));
  assert.deepEqual(saved[0].messages.at(-1), { role: "assistant", text: "Een lang antwoord", truncated: true });
  assert.equal(saved[0].id, "a");

  // After a reload the status is read back.
  const { renameChat } = await loadChats();
  renameChat("a", "Herladen");
  assert.equal(JSON.parse(storage.getItem(key))[0].messages.at(-1).truncated, true);
});
