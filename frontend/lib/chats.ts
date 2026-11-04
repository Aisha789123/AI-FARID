import { useSyncExternalStore } from "react";

export type Message = {
  role: "user" | "assistant";
  text: string;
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
};

const key = "ai-farid:chats";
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
      (message) => (message?.role === "user" || message?.role === "assistant") && typeof message.text === "string",
    )
  );
}

function load(): State {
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
  state = { chats, error };
  listeners.forEach((listener) => listener());
}

function getSnapshot(): State {
  state ??= load();
  return state;
}

function current(): Chat[] {
  return getSnapshot().chats;
}

// Another tab changed the chats: show its version instead of overwriting it later.
function handleStorage(event: StorageEvent) {
  if (event.key !== key) return;
  state = load();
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
