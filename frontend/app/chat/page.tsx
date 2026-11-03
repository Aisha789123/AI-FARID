"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import Composer from "./composer";
import Sidebar from "./sidebar";

type Message = {
  id: number;
  role: "user" | "assistant";
  text: string;
};

const sampleReplies = [
  "Thanks for your message! I'm still being built, so this is a sample reply.",
  "Good question. Real AI answers are coming soon.",
  "I hear you. For now I can only send example responses.",
];

const suggestions = [
  "Explain a difficult concept simply",
  "Help me write a professional email",
  "Give me ideas for a new project",
];

function getReply(turn: number) {
  return sampleReplies[turn % sampleReplies.length];
}

export default function Chat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  function send(text: string) {
    const id = messages.length;
    setMessages([
      ...messages,
      { id, role: "user", text },
      { id: id + 1, role: "assistant", text: getReply(id / 2) },
    ]);
  }

  function newChat() {
    setMessages([]);
    setMenuOpen(false);
  }

  return (
    <div className="flex h-dvh">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} onNewChat={newChat} />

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
              {messages.map((message) =>
                message.role === "user" ? (
                  <li
                    key={message.id}
                    className="max-w-[85%] self-end whitespace-pre-wrap break-words rounded-2xl bg-surface px-4 py-2.5 leading-7"
                  >
                    {message.text}
                  </li>
                ) : (
                  <li key={message.id} className="flex gap-4">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-line">
                      <Image src="/logo-mark.png" alt="" width={349} height={344} className="h-3.5 w-auto dark:invert" />
                    </span>
                    <p className="min-w-0 whitespace-pre-wrap break-words pt-0.5 leading-7">{message.text}</p>
                  </li>
                ),
              )}
            </ul>
          )}
          <div ref={bottomRef} />
        </div>

        <Composer onSend={send} />
      </main>
    </div>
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
