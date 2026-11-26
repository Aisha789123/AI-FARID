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
};

type State = {
  chats: Chat[];
  error: string | null;
  // The chat that was open when the page was last left or reloaded.
  lastId: string | null;
};

const key = "ai-farid:chats";
const activeKey = "ai-farid:active";
const maxTitle = 40;
const maxRename = 80;

// Loaded on first use in the browser. Nothing is written until the user changes something,
// so stored chats are never overwritten by an empty list during start-up.
let state: State | null = null;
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
    localStorage.setItem(key, JSON.stringify(chats));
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
  return getSnapshot().chats;
}

// Another tab changed the chats: show its version instead of overwriting it later.
function handleStorage(event: StorageEvent) {
  if (event.key !== key) return;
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

export function makeTitle(text: string): string {
  const title = text.replace(/\s+/g, " ").trim();
  if (title.length <= maxTitle) return title;

  const cut = title.slice(0, maxTitle);
  const space = cut.lastIndexOf(" ");
  return `${space > maxTitle / 2 ? cut.slice(0, space) : cut}…`;
}

export function createChat(message: Message): string {
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const chat = { id, title: makeTitle(message.text), messages: [message], updatedAt: Date.now() };
  save([chat, ...current()]);
  return id;
}

// Does nothing when the chat no longer exists, e.g. after it was deleted.
export function addMessage(id: string, message: Message) {
  const chat = current().find((chat) => chat.id === id);
  if (!chat) return;

  const updated = { ...chat, messages: [...chat.messages, message], updatedAt: Date.now() };
  save([updated, ...current().filter((chat) => chat.id !== id)]);
}

export function renameChat(id: string, title: string) {
  const clean = title.replace(/\s+/g, " ").trim().slice(0, maxRename);
  if (!clean) return;
  save(current().map((chat) => (chat.id === id ? { ...chat, title: clean } : chat)));
}

export function deleteChat(id: string) {
  save(current().filter((chat) => chat.id !== id));
}
