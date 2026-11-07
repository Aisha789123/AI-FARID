"use client";

import Image from "next/image";
import { Suspense, useEffect, useRef, useState } from "react";
import { sendMessage } from "@/lib/api";
import { addMessage, createChat, deleteChat, renameChat, useChats, type Message } from "@/lib/chats";
import Composer from "./composer";
import CopyButton from "./copy-button";
import Markdown from "./markdown";
import Sidebar from "./sidebar";

const noMessages: Message[] = [];

const suggestions = [
  "Explain a difficult concept simply",
  "Help me write a professional email",
  "Give me ideas for a new project",
];

export default function Chat() {
  const store = useChats();
  const chats = store?.chats ?? [];
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = chats.find((chat) => chat.id === activeId);
  const messages = active?.messages ?? noMessages;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const request = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy, error]);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  async function send(text: string) {
    // A ref instead of `busy` state, so two quick clicks can't both get through before a re-render.
    if (request.current) return;

    const controller = new AbortController();
    request.current = controller;
    const message: Message = { role: "user", text };
    // Errors live in separate state, so they are never saved or sent to the model.
    const history = [...messages, message].map(({ role, text }) => ({ role, content: text }));

    let chatId = active?.id;
    if (chatId) {
      addMessage(chatId, message);
    } else {
      chatId = createChat(message);
      setActiveId(chatId);
    }
    setError(null);
    setBusy(true);

    try {
      const reply = await sendMessage(history, controller.signal);
      // The reply belongs to the chat it was asked in, and is dropped if that request was cancelled.
      if (!controller.signal.aborted) addMessage(chatId, { role: "assistant", text: reply });
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  function cancel() {
    request.current?.abort();
    request.current = null;
    setBusy(false);
    setError(null);
  }

  // The chat is only created and saved once the first message is sent.
  function newChat() {
    cancel();
    setActiveId(null);
    setMenuOpen(false);
  }

  function openChat(id: string) {
    if (id !== activeId) {
      cancel();
      setActiveId(id);
    }
    setMenuOpen(false);
  }

  function removeChat(id: string) {
    if (id === activeId) {
      cancel();
      setActiveId(null);
    }
    deleteChat(id);
  }

  return (
    <div className="flex h-dvh">
      <Sidebar
        open={menuOpen}
        chats={chats}
        activeId={active?.id ?? null}
        onClose={() => setMenuOpen(false)}
        onNewChat={newChat}
        onOpenChat={openChat}
        onRename={renameChat}
        onDelete={removeChat}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-line px-4 md:hidden">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            className="rounded-lg p-2 text-muted hover:bg-surface hover:text-foreground"
          >
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5">
              <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" strokeLinecap="round" />
            </svg>
          </button>
          <h1 className="text-sm font-semibold tracking-[0.18em]">A.I. FARID</h1>
          <button
            type="button"
            onClick={newChat}
            aria-label="New chat"
            className="rounded-lg p-2 text-muted hover:bg-surface hover:text-foreground"
          >
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5">
              <path d="M8 3v10M3 8h10" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto">
          {messages.length === 0 ? (
            <Welcome onPick={send} />
          ) : (
            <ul className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-8 sm:px-6">
              {messages.map((message, index) =>
                message.role === "user" ? (
                  <li
                    key={index}
                    className="max-w-[85%] self-end whitespace-pre-wrap break-words rounded-2xl bg-surface px-4 py-2.5 leading-7"
                  >
                    {message.text}
                  </li>
                ) : (
                  <li key={index} className="flex gap-4">
                    <Avatar />
                    <div className="min-w-0 flex-1 pt-0.5">
                      <Markdown text={message.text} />
                      <div className="mt-2 -ml-2">
                        <CopyButton text={message.text} label="Copy response" />
                      </div>
                    </div>
                  </li>
                ),
              )}
              {busy && (
                <li className="flex gap-4" aria-live="polite">
                  <Avatar />
                  <p className="animate-pulse pt-0.5 leading-7 text-muted">Thinking…</p>
                </li>
              )}
              {error && (
                <li role="alert" className="rounded-2xl border border-line px-4 py-3 text-sm leading-6 text-muted">
                  {error}
                </li>
              )}
            </ul>
          )}
          <div ref={bottomRef} />
        </div>

        {store?.error && (
          <p role="status" className="mx-auto w-full max-w-3xl px-4 pb-2 text-center text-xs leading-5 text-muted sm:px-6">
            {store.error}
          </p>
        )}
        <Suspense>
          <Composer onSend={send} busy={busy} />
        </Suspense>
      </main>
    </div>
  );
}

function Avatar() {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-line">
      <Image src="/logo-mark.png" alt="" width={349} height={344} className="h-3.5 w-auto dark:invert" />
    </span>
  );
}

function Welcome({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="mx-auto flex h-full w-full max-w-3xl flex-col items-center justify-center px-6 py-12 text-center">
      <Image src="/logo-mark.png" alt="" width={349} height={344} className="h-10 w-auto dark:invert" />
      <h2 className="mt-8 text-2xl font-semibold tracking-tight sm:text-3xl">How can I help you today?</h2>
      <p className="mt-3 text-muted">Ask a question or pick a suggestion to begin.</p>
      <div className="mt-10 grid w-full gap-3 sm:grid-cols-3">
        {suggestions.map((text) => (
          <button
            key={text}
            type="button"
            onClick={() => onPick(text)}
            className="rounded-2xl border border-line px-4 py-3.5 text-left text-sm leading-5 transition-colors hover:bg-surface"
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
