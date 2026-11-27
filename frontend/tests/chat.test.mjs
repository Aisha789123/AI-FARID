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
  assert.deepEqual(serve.request.body, { messages: question, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
  assert.match(serve.request.url, /\/chat\/stream$/);
});

test("the stream request still works when browser timezone lookup is unavailable", async (t) => {
  t.mock.method(Intl, "DateTimeFormat", () => { throw new Error("Unavailable"); });
  serve(lines(context, { text: "Hallo" }, { done: true }));
  await read();
  assert.deepEqual(serve.request.body, { messages: question });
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

test("malformed stream events report a controlled error and cancel the reader", async () => {
  for (const malformed of [null, [], 42, { text: {} }, { done: "true" }, { context_messages: "1" }]) {
    let cancelled = false;
    globalThis.fetch = async () => new Response(new ReadableStream({
      start(stream) {
        stream.enqueue(encoder.encode(lines(context, malformed, { done: true })));
      },
      cancel() {
        cancelled = true;
      },
    }));
    await assert.rejects(read(), /connection to the A.I. FARID server was lost/);
    assert.equal(cancelled, true);
  }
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

const user = (text) => ({ role: "user", text });
const savedChat = (id) => JSON.parse(storage.getItem(key)).find((chat) => chat.id === id);

test("titles extract topics in Dutch, English and Urdu", async () => {
  const { makeTitle } = await loadChats();
  assert.equal(makeTitle("Hallo! Kun je een formele e-mail schrijven?"), "Een formele e-mail schrijven");
  assert.equal(makeTitle("How do I reverse a list in Python?"), "Reverse a list in Python");
  assert.equal(makeTitle("السلام علیکم، پاکستان کا دارالحکومت کون سا ہے؟"), "پاکستان کا دارالحکومت");
});

test("greetings, vague requests and unusual input get safe fallback titles", async () => {
  const { makeTitle } = await loadChats();
  for (const text of ["", " 🤔 !!! ", "Hey there!", "Can you help me?", "I have a coding question.", "Hi! I have a question. Can you help me?"]) {
    assert.equal(makeTitle(text), "New chat");
  }
  assert.equal(makeTitle("Hoi! Ik heb een vraag."), "Nieuw gesprek");
  assert.equal(makeTitle("سلام! میری مدد کریں۔"), "نئی گفتگو");
  assert.equal(makeTitle("Hi! I have a question. How do I format dates?"), "Format dates");
});

test("titles skip pasted code and bound long text at word or grapheme boundaries", async () => {
  const { makeTitle } = await loadChats();
  const code = ["```python", "def reverse(items):", "    return items[::-1]", "```"].join("\n");
  assert.equal(makeTitle(code), "Code discussion");
  assert.equal(makeTitle("const items = [1, 2];\nitems.reverse();"), "Code discussion");
  assert.equal(makeTitle(code + "\nCan you explain Python list slicing?"), "Explain Python list slicing");
  assert.equal(makeTitle("Explain asynchronous programming patterns for frontend developers " + "detail ".repeat(400)),
    "Explain asynchronous programming patterns");
  const letter = "𐐨";
  const title = makeTitle(letter.repeat(100));
  assert.equal(Array.from(title).length, 48);
  assert.equal(title.isWellFormed(), true);
});

test("a provisional title improves on the first meaningful user message after reload", async () => {
  storage = fakeStorage([]);
  const { createChat } = await loadChats();
  const id = createChat(user("Hoi"));
  const { addMessage } = await loadChats();
  addMessage(id, { role: "assistant", text: "Hier is een reactie", stopped: true });
  addMessage(id, user("Ik heb een vraag"));
  assert.equal(savedChat(id).title, "Nieuw gesprek");
  addMessage(id, user("Hoe kan ik Python-lijsten sorteren?"));
  addMessage(id, user("Ook een andere vraag"));
  assert.equal(savedChat(id).title, "Python-lijsten sorteren");
});

test("titles extract subjects from common request templates without losing technical names", async () => {
  const { makeTitle } = await loadChats();
  assert.equal(makeTitle("Hoe maak ik een REST API met Laravel?"), "REST API met Laravel");
  assert.equal(makeTitle("Schrijf een korte uitleg over Docker Compose."), "Docker Compose");
  assert.equal(makeTitle("Can you compare Python and JavaScript?"), "Python vs JavaScript");
  assert.equal(makeTitle("What are JavaScript arrays?"), "JavaScript arrays");
  assert.equal(makeTitle("Compare C++ and C#?"), "C++ vs C#");
  assert.equal(makeTitle("Can you explain?"), "New chat");
  assert.equal(makeTitle("Maak een uitgebreide"), "Nieuw gesprek");
  assert.equal(makeTitle("Schrijf een korte uitleg"), "Nieuw gesprek");
  assert.equal(makeTitle("東京の公共交通"), "東京の公共交通");
});

test("a manual rename protects a provisional title, even if the user keeps the displayed text", async () => {
  storage = fakeStorage([]);
  const { createChat, renameChat } = await loadChats();
  const id = createChat(user("Hello"));
  renameChat(id, "New chat");
  const { addMessage } = await loadChats();
  addMessage(id, user("Explain Python list slicing"));
  assert.equal(savedChat(id).title, "New chat");
});

test("legacy records retain titles and remain unpinned by default", async () => {
  const old = { ...chat("old", user("Hi")), title: "My old title" };
  storage = fakeStorage([old]);
  const { addMessage, groupChats } = await loadChats();
  addMessage(old.id, user("Explain async JavaScript"));
  const saved = savedChat(old.id);
  assert.equal(saved.title, old.title);
  assert.equal(saved.pinned, undefined);
  assert.notEqual(groupChats([saved], new Date(saved.updatedAt))[0][0], "Pinned");
});

test("pin and unpin persist after reload without changing recency or other fields", async () => {
  const old = chat("old", ask);
  storage = fakeStorage([old]);
  const { setChatPinned } = await loadChats();
  setChatPinned(old.id, true);
  assert.deepEqual(savedChat(old.id), { ...old, pinned: true });
  const reopened = await loadChats();
  assert.equal(reopened.groupChats([savedChat(old.id)], new Date(old.updatedAt))[0][0], "Pinned");
  reopened.setChatPinned(old.id, false);
  assert.deepEqual(savedChat(old.id), { ...old, pinned: false });
});

test("late replies keep cross-tab pins and renames and never recreate a deleted chat", async () => {
  storage = fakeStorage([]);
  const first = await loadChats();
  const second = await loadChats();
  const id = first.createChat(user("Hello"));
  second.renameChat(id, "My manual title");
  second.setChatPinned(id, true);
  // These writes run before the first tab receives any storage events.
  first.addMessage(id, { role: "assistant", text: "Hi there" });
  first.addMessage(id, user("Explain timezone conversions"));
  assert.equal(savedChat(id).title, "My manual title");
  assert.equal(savedChat(id).pinned, true);
  assert.equal(savedChat(id).messages.length, 3);
  second.deleteChat(id);
  first.addMessage(id, { role: "assistant", text: "Late reply" });
  assert.equal(savedChat(id), undefined);
});

test("a new reply cannot attach to a different question added in another tab", async () => {
  storage = fakeStorage([chat("parallel", ask)]);
  const first = await loadChats();
  const second = await loadChats();
  first.addMessage("parallel", user("First tab"));
  const context = second.addMessage("parallel", user("Second tab"));
  assert.deepEqual(context, [ask, user("First tab"), user("Second tab")]);
  first.addMessage("parallel", user("New question"));
  assert.equal(second.replaceChatTail("parallel", context, context.length,
    [{ role: "assistant", text: "Stale answer" }]), false);
  assert.deepEqual(savedChat("parallel").messages, [...context, user("New question")]);
});

test("storage failure keeps in-memory chats available for later edits", async () => {
  storage = fakeStorage([]);
  const setItem = storage.setItem;
  storage.setItem = () => { throw new DOMException("Full", "QuotaExceededError"); };
  const { createChat, renameChat, addMessage } = await loadChats();
  const id = createChat(user("Hi"));
  renameChat(id, "Recovered title");
  storage.setItem = setItem;
  addMessage(id, user("Explain timezones"));
  assert.equal(savedChat(id).title, "Recovered title");
  assert.equal(savedChat(id).messages.length, 2);
});

test("regeneration replaces only the answer and preserves newer metadata after reload", async () => {
  const original = { ...chat("regen", ask), messages: [ask, { role: "assistant", text: "Previous", stopped: true }] };
  storage = fakeStorage([original]);
  const firstTab = await loadChats();
  const secondTab = await loadChats();
  secondTab.renameChat(original.id, "New title");
  secondTab.setChatPinned(original.id, true);
  const answer = { role: "assistant", text: "Replacement" };
  assert.equal(firstTab.replaceChatTail(original.id, original.messages, 1, [answer]), true);
  const reloaded = await loadChats();
  assert.equal(reloaded.replaceChatTail(original.id, original.messages, 1, [answer]), false);
  assert.deepEqual(savedChat(original.id).messages, [ask, answer]);
  assert.equal(savedChat(original.id).title, "New title");
  assert.equal(savedChat(original.id).pinned, true);
  secondTab.deleteChat(original.id);
  assert.equal(firstTab.replaceChatTail(original.id, [ask, answer], 1, [answer]), false);
  assert.equal(savedChat(original.id), undefined);
});

test("resending an edit replaces the last exchange atomically and rejects stale edits", async () => {
  const original = { ...chat("edit", ask), title: "Manual", pinned: true, messages: [
    user("Earlier"), { role: "assistant", text: "Earlier answer" }, ask, { role: "assistant", text: "Old answer" },
  ] };
  storage = fakeStorage([original]);
  const firstTab = await loadChats();
  const secondTab = await loadChats();
  const replacement = [user("اردو\nNew line"), { role: "assistant", text: "New answer" }];
  assert.deepEqual(savedChat(original.id).messages, original.messages);
  assert.equal(firstTab.replaceChatTail(original.id, original.messages, 2, replacement), true);
  assert.equal(secondTab.replaceChatTail(original.id, original.messages, 2, replacement), false);
  const persisted = savedChat(original.id);
  assert.deepEqual(persisted.messages, [...original.messages.slice(0, 2), ...replacement]);
  assert.equal(persisted.title, "Manual");
  assert.equal(persisted.pinned, true);
});

test("search matches title and message terms without modifying the inputs", async () => {
  const { searchChats } = await loadChats();
  const entries = [
    { ...chat("a", user("Cafe\u0301\nmeeting")), title: "Planning", pinned: true },
    chat("b", user("پاکستان کا دارالحکومت")),
    chat("c", ask, { role: "assistant", text: "TypeScript example" }),
  ];
  const before = structuredClone(entries);
  assert.deepEqual(searchChats(entries, " CAFÉ planning ").map(({ id }) => id), ["a"]);
  assert.deepEqual(searchChats(entries, "دارالحکومت").map(({ id }) => id), ["b"]);
  assert.deepEqual(searchChats(entries, "typescript").map(({ id }) => id), ["c"]);
  assert.deepEqual(searchChats(entries, "missing"), []);
  assert.deepEqual(searchChats(entries, ""), before);
  assert.deepEqual(searchChats(entries, " "), before);
  assert.deepEqual(entries, before);
});

test("the same chats move between recency groups when the supplied local date changes", async () => {
  const { groupChats } = await loadChats();
  const midnight = new Date(2026, 2, 29);
  const latest = { ...chat("latest"), updatedAt: new Date(2026, 2, 28, 23, 59).getTime() };
  const before = new Date(midnight.getTime() - 1);
  const nextDay = new Date(2026, 2, 30);

  assert.equal(groupChats([latest], before)[0][0], "Today");
  assert.equal(groupChats([latest], midnight)[0][0], "Yesterday");
  assert.equal(groupChats([latest], nextDay)[0][0], "Last 7 days");
});

test("date groups use local calendar days, pinned first, newest first within each group", async () => {
  const { groupChats } = await loadChats();
  const now = new Date(2026, 10, 26, 0, 15);
  const entry = (id, daysAgo, hour = 0, pinned = false) => ({
    ...chat(id), updatedAt: new Date(2026, 10, 26 - daysAgo, hour).getTime(), pinned,
  });
  const entries = [
    entry("old", 30), entry("week", 6), entry("early", 0), entry("month", 29),
    entry("yesterday", 1, 23), entry("pin", 90, 0, true),
    { ...entry("latest", 0), updatedAt: now.getTime() },
  ];
  const before = structuredClone(entries);
  assert.deepEqual(groupChats(entries, now).map(([label, chats]) => [label, chats.map(({ id }) => id)]), [
    ["Pinned", ["pin"]], ["Today", ["latest", "early"]], ["Yesterday", ["yesterday"]],
    ["Last 7 days", ["week"]], ["Last 30 days", ["month"]], ["Older", ["old"]],
  ]);
  assert.deepEqual(entries, before);
});
