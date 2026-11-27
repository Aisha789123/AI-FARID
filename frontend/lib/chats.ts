import { useSyncExternalStore } from "react";

export type Message = {
  role: "user" | "assistant";
  text: string;
  // Set on a reply the user stopped. Older saved messages don't have it.
  stopped?: boolean;
  // Set on a reply that reached the model's length limit and is incomplete.
  truncated?: boolean;
};

export type Chat = {
  id: string;
  title: string;
  messages: Message[];
  updatedAt: number;
  // Only new chats with an inconclusive opening may get a later automatic title.
  needsTitle?: boolean;
  pinned?: boolean;
};

type State = {
  chats: Chat[];
  error: string | null;
  // The chat that was open when the page was last left or reloaded.
  lastId: string | null;
};

const key = "ai-farid:chats";
const activeKey = "ai-farid:active";
const maxTitle = 48;
const maxRename = 80;

// Loaded on first use in the browser. Nothing is written until the user changes something,
// so stored chats are never overwritten by an empty list during start-up.
let state: State | null = null;
let lastSaved: string | null | undefined;
const listeners = new Set<() => void>();

function isChat(value: unknown): value is Chat {
  const chat = value as Chat;
  return (
    typeof chat?.id === "string" &&
    typeof chat.title === "string" &&
    typeof chat.updatedAt === "number" &&
    Array.isArray(chat.messages) &&
    chat.messages.every(
      (message) =>
        (message?.role === "user" || message?.role === "assistant") &&
        typeof message.text === "string" &&
        (message.stopped === undefined || typeof message.stopped === "boolean") &&
        (message.truncated === undefined || typeof message.truncated === "boolean"),
    )
  );
}

function load(): Omit<State, "lastId"> {
  let raw: string | null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return { chats: [], error: "Chats can't be saved because browser storage is disabled." };
  }
  lastSaved = raw;
  return parseChats(raw);
}

function parseChats(raw: string | null): Omit<State, "lastId"> {
  if (!raw) return { chats: [], error: null };

  try {
    const data: unknown = JSON.parse(raw);
    return { chats: Array.isArray(data) ? data.filter(isChat) : [], error: null };
  } catch {
    return { chats: [], error: "Your saved chats couldn't be read." };
  }
}

function loadLastId(): string | null {
  try {
    return localStorage.getItem(activeKey);
  } catch {
    return null;
  }
}

// Each tab saves the chat it opens, so a reload opens the chat that was opened last in any tab.
// Other tabs are not switched while they are open.
export function saveLastId(id: string | null) {
  try {
    if (id) localStorage.setItem(activeKey, id);
    else localStorage.removeItem(activeKey);
  } catch {
    // Without storage the chat simply isn't reopened after a reload.
  }
}

function save(chats: Chat[]) {
  let error: string | null = null;
  try {
    const raw = JSON.stringify(chats);
    localStorage.setItem(key, raw);
    lastSaved = raw;
  } catch (err) {
    error =
      err instanceof DOMException && err.name === "QuotaExceededError"
        ? "Browser storage is full. Delete old chats to keep saving new messages."
        : "Chats can't be saved because browser storage is disabled.";
  }
  state = { chats, error, lastId: state?.lastId ?? null };
  listeners.forEach((listener) => listener());
}

function getSnapshot(): State {
  // The last chat is read only once, at start-up; after that the page keeps track of the open chat itself.
  state ??= { ...load(), lastId: loadLastId() };
  return state;
}

function current(): Chat[] {
  const snapshot = getSnapshot();
  // A write in another tab may arrive before its storage event.
  try {
    const raw = localStorage.getItem(key);
    if (raw !== lastSaved) {
      const latest = parseChats(raw);
      if (!latest.error) return latest.chats;
    }
  } catch {
    // Continue with in-memory chats when storage is inaccessible.
  }
  return snapshot.chats;
}

// Another tab changed the chats: show its version instead of overwriting it later.
function handleStorage(event: StorageEvent) {
  if (event.key !== key && event.key !== null) return;
  state = { ...load(), lastId: state?.lastId ?? null };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener("storage", handleStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", handleStorage);
  };
}

// null while rendering on the server and during hydration, when storage isn't available yet.
export function useChats(): State | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const greeting = /^(?:good (?:morning|afternoon|evening)|hey there|hello|hi|hey|hoi|hallo|hé|goedemorgen|goedemiddag|goedenavond|السلام علیکم|اسلام علیکم|وعلیکم السلام|سلام|ہیلو)(?=$|[\s,!.؟،:])[\s,!.؟،:]*/iu;
const requestLead = /^(?:(?:(?:can|could|would) you|(?:kun|kan|kunt|zou) (?:je|jij|u)|how (?:do|can|should) (?:i|we)|hoe (?:kan|moet) ik|please|alsjeblieft|alstublieft|براہ کرم|help me (?:with|to)|help (?:me|mij) met|i have a question about|ik heb een vraag over)\s+)+/iu;
const vagueTopics = [
  /^(?:help(?: me)?|i (?:have a (?:programming |coding )?question|need help)|what can you do|how are you|thank(?:s| you)|(?:explain|fix|check|review|look at) (?:this(?: code)?|it|the code))$/iu,
  /^(?:help(?: mij)?|(?:(?:me|mij) )?helpen|ik heb (?:een (?:programmeer)?vraag|hulp nodig)|wat kun je|dank(?: je| u)?(?: wel)?|hoe gaat het|leg dit uit|bekijk dit|los dit op|verbeter dit)$/iu,
  /^(?:میری مدد کریں|مدد کریں|مجھے مدد چاہیے|میرا ایک سوال ہے|آپ کیسے ہیں|یہ کیا ہے|شکریہ|test(?:ing)?)$/iu,
];
const codeLine = /^(?:(?:async\s+)?(?:def|class|function|const|let|var|import|return|export|package|SELECT|INSERT|UPDATE)\s|from\s+\S+\s+import\s|[{}[\];]|\/\/|#include|<\w|[\p{ID_Continue}.]+\s*(?:\([^)]*\)\s*;?$|=(?!=)))/u;
const fence = /^(?:\x60{3}|~{3})/u;
const subjectLead = /^(?:how (?:do|can) (?:i|we) (?:make|build|create) (?:a |an |the )?|hoe maak ik (?:een |de |het )?|(?:write|give) (?:me )?(?:a |an )?(?:short |brief |detailed )?(?:explanation|overview|guide) (?:of|on|about) |(?:schrijf|maak|geef) (?:een )?(?:korte |beknopte |uitgebreide )?(?:uitleg|handleiding|overzicht) (?:over|van) |what (?:is|are) (?:a |an |the )?)/iu;
const bareRequest = /^(?:explain|compare|how (?:do|can) (?:i|we)(?: (?:make|build|create)(?: (?:a|an|the))?)?|hoe maak ik(?: (?:een|de|het))?|(?:schrijf|maak|geef) (?:een )?(?:korte|beknopte|uitgebreide)(?: (?:uitleg|handleiding|overzicht))?)$/iu;

function limitText(text: string, length: number): string {
  let result = "";
  let count = 0;
  for (const { segment } of graphemes.segment(text)) {
    if (count++ === length) break;
    result += segment;
  }
  return result;
}

function titleCandidate(text: string): { title: string; needsTitle: boolean } {
  const urdu = /\p{Script=Arabic}/u.test(text);
  const dutch = /\b(?:hallo|hoi|goedemorgen|goedemiddag|goedenavond|je|jij|met|graag|vraag|dit|dank|schrijf|maak)\b/iu.test(text);
  let inCode = false;
  let hasCode = false;
  for (const line of text.normalize("NFC").split(/\r?\n/u)) {
    const clean = line.trim().replace(/\s+/gu, " ");
    if (fence.test(clean)) {
      inCode = !inCode;
      hasCode = true;
      continue;
    }
    if (inCode || codeLine.test(clean)) {
      hasCode = true;
      continue;
    }
    const sentence = clean.split(/[.!?؟۔]\s+/u)
      .map((part) => {
        const request = part.replace(/^(?:[-*]\s+|#{1,6}\s+)/u, "").replace(greeting, "")
          .replace(/^[\p{P}\s]+|[\p{P}\s]+$/gu, (punctuation, index) => index > 0 && punctuation.startsWith("#") ? "#" : "");
        if (bareRequest.test(request)) return "";
        const subject = request.replace(subjectLead, "");
        return (subject === request ? request.replace(requestLead, "").replace(subjectLead, "") : subject)
          .replace(/^(?:compare|vergelijk) (.+?) (?:and|en|with|met) (.+)$/iu, "$1 vs $2");
      })
      .find((part) => /\p{L}/u.test(part) && !bareRequest.test(part) && !vagueTopics.some((vague) => vague.test(part)));
    if (!sentence) continue;

    const label = sentence.replace(/\s+(?:کون سا ہے|کون سی ہے|کیا ہے)$/u, "").split(" ").slice(0, 6).join(" ");
    const bounded = limitText(label, maxTitle);
    const wholeWords = bounded === label ? label : bounded.replace(/\s+\S*$/u, "") || bounded;
    const title = wholeWords.replace(/(?:\s+(?:a|an|the|with|in|for|to|and|of|de|het|een|en|voor|van|met|کا|کی|کے|میں|اور))+$/iu, "");
    return { title: limitText(title.replace(/^\p{Ll}(?=\p{Ll})/u, (first) => first.toUpperCase()), maxTitle), needsTitle: false };
  }
  const title = hasCode
    ? urdu ? "کوڈ پر گفتگو" : dutch ? "Gesprek over code" : "Code discussion"
    : urdu ? "نئی گفتگو" : dutch ? "Nieuw gesprek" : "New chat";
  return { title, needsTitle: true };
}

export function makeTitle(text: string): string {
  return titleCandidate(text).title;
}

export function createChat(message: Message): string {
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const chat = { id, ...titleCandidate(message.text), messages: [message], updatedAt: Date.now() };
  save([chat, ...current()]);
  return id;
}

// Does nothing when the chat no longer exists, e.g. after it was deleted.
export function addMessage(id: string, message: Message) {
  const chats = current();
  const chat = chats.find((chat) => chat.id === id);
  if (!chat) return;

  const updated = { ...chat, messages: [...chat.messages, message], updatedAt: Date.now() };
  if (chat.needsTitle === true && message.role === "user") {
    const candidate = titleCandidate(message.text);
    if (!candidate.needsTitle) Object.assign(updated, candidate);
  }
  save([updated, ...chats.filter((chat) => chat.id !== id)]);
  return updated.messages;
}

export function replaceChatTail(id: string, expected: Message[], start: number, replacement: Message[]) {
  const chats = current();
  const chat = chats.find((chat) => chat.id === id);
  if (!chat || chat.messages.length !== expected.length || !chat.messages.every((message, index) => {
    const previous = expected[index];
    return message.role === previous.role && message.text === previous.text
      && message.stopped === previous.stopped && message.truncated === previous.truncated;
  })) return false;

  const updated = { ...chat, messages: [...chat.messages.slice(0, start), ...replacement], updatedAt: Date.now() };
  save([updated, ...chats.filter((chat) => chat.id !== id)]);
  return true;
}

export function renameChat(id: string, title: string) {
  const clean = limitText(title.replace(/\s+/g, " ").trim(), maxRename);
  if (!clean) return;
  const chats = current();
  if (!chats.some((chat) => chat.id === id)) return;
  save(chats.map((chat) => chat.id === id
    ? { ...chat, title: clean, ...(chat.needsTitle === true && { needsTitle: false }) }
    : chat));
}

export function setChatPinned(id: string, pinned: boolean) {
  const chats = current();
  if (!chats.some((chat) => chat.id === id)) return;
  save(chats.map((chat) => chat.id === id ? { ...chat, pinned } : chat));
}

export function deleteChat(id: string) {
  save(current().filter((chat) => chat.id !== id));
}

function searchable(text: string) {
  return text.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ");
}

export function searchChats(chats: Chat[], query: string): Chat[] {
  const terms = searchable(query).trim().split(" ").filter(Boolean);
  if (!terms.length) return chats;
  return chats.filter(({ title, messages }) => {
    const fields = [title, ...messages.map(({ text }) => text)].map(searchable);
    return terms.every((term) => fields.some((field) => field.includes(term)));
  });
}

export function groupChats(chats: Chat[], now: Date) {
  // Compare local calendar days, including around daylight saving changes.
  const startOfDay = (daysAgo: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo).getTime();
  const today = startOfDay(0);
  const yesterday = startOfDay(1);
  const week = startOfDay(6);
  const month = startOfDay(29);
  const groups = {
    Pinned: [] as Chat[],
    Today: [] as Chat[],
    Yesterday: [] as Chat[],
    "Last 7 days": [] as Chat[],
    "Last 30 days": [] as Chat[],
    Older: [] as Chat[],
  };
  for (const chat of [...chats].sort((a, b) => b.updatedAt - a.updatedAt)) {
    if (chat.pinned === true) groups.Pinned.push(chat);
    else if (chat.updatedAt >= today) groups.Today.push(chat);
    else if (chat.updatedAt >= yesterday) groups.Yesterday.push(chat);
    else if (chat.updatedAt >= week) groups["Last 7 days"].push(chat);
    else if (chat.updatedAt >= month) groups["Last 30 days"].push(chat);
    else groups.Older.push(chat);
  }
  return Object.entries(groups).filter(([, entries]) => entries.length);
}
