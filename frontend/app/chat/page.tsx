"use client";

import Image from "next/image";
import { Suspense, useEffect, useRef, useState } from "react";
import { streamMessage } from "@/lib/api";
import { addMessage, createChat, deleteChat, renameChat, replaceChatTail, saveLastId, useChats, type Message } from "@/lib/chats";
import Composer from "./composer";
import CopyButton, { copyButtonStyle } from "./copy-button";
import EditMessage from "./edit-message";
import Markdown from "./markdown";
import Sidebar from "./sidebar";

const noMessages: Message[] = [];

// Tells a stop by the user apart from other cancels (switching chats) and from network errors.
const stopReason = "stopped by user";

function stopped(controller: AbortController) {
  return controller.signal.reason === stopReason;
}

const suggestions = [
  "Explain a difficult concept simply",
  "Help me write a professional email",
  "Give me ideas for a new project",
];

export default function Chat() {
  const store = useChats();
  const chats = store?.chats ?? [];
  // undefined until the user picks a chat; until then the chat that was open before a reload is shown.
  // Taken from the store, so the first render matches the server (store is null during hydration).
  const [pickedId, setPickedId] = useState<string | null>();
  const activeId = pickedId === undefined ? (store?.lastId ?? null) : pickedId;
  const active = chats.find((chat) => chat.id === activeId);
  const messages = active?.messages ?? noMessages;
  // Taken from the saved reply, so the notice belongs to this chat and is still there after a reload.
  const last = messages[messages.length - 1];
  const cutOff = last?.truncated === true && !last.stopped;
  const [busy, setBusy] = useState(false);
  // The reply while it streams in; null until the first piece arrives.
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ chatId: string; index: number; expected: Message[] } | null>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const editing = edit !== null && edit.chatId === active?.id;
  const editableIndex = last?.role === "user" ? messages.length - 1
    : last?.role === "assistant" && messages.at(-2)?.role === "user" ? messages.length - 2 : -1;
  // The chat whose last reply was written without all earlier messages, because they didn't fit.
  const [trimmedId, setTrimmedId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const request = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  // Only follow new text while the user is at the bottom, not while they scroll up to read.
  const atBottom = useRef(true);

  useEffect(() => {
    // Another tab may delete the active chat while its reply is streaming here.
    if (store && activeId && !active) request.current?.abort();
  }, [store, activeId, active]);

  useEffect(() => {
    if (atBottom.current) bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy, error]);

  useEffect(() => {
    if (atBottom.current) bottomRef.current?.scrollIntoView();
  }, [draft]);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.isComposing && menuOpen) closeMenu();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [menuOpen]);

  async function send(text: string) {
    // A ref instead of `busy` state, so two quick clicks can't both get through before a re-render.
    if (request.current || editing) return;

    const message: Message = { role: "user", text };
    if (active) {
      const history = addMessage(active.id, message);
      if (history) await generate(active.id, history);
      return;
    }
    const chatId = createChat(message);
    setActiveId(chatId);
    await generate(chatId, [message]);
  }

  function regenerate() {
    if (editing || !active || last?.role !== "assistant" || messages.at(-2)?.role !== "user") return;
    void generate(active.id, messages.slice(0, -1), { start: messages.length - 1, expected: messages });
  }

  function closeEdit() {
    setEdit(null);
    editButton.current?.focus();
  }

  function resendEdit(text: string) {
    if (!edit || !editing || request.current) return;
    const question: Message = { role: "user", text };
    closeEdit();
    void generate(edit.chatId, [...edit.expected.slice(0, edit.index), question], {
      start: edit.index, expected: edit.expected, question,
    });
  }

  async function generate(
    chatId: string, input: Message[], replacement?: { start: number; expected: Message[]; question?: Message },
  ) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const history = input.map(({ role, text }) => ({ role, content: text }));
    setError(null);
    setBusy(true);
    atBottom.current = true;

    let reply = "";
    let timer: number | undefined;
    // Pieces arrive many times per second; showing them about every 100 ms saves renders.
    function show() {
      timer = undefined;
      if (request.current === controller) setDraft(reply);
    }

    try {
      const { context, truncated } = await streamMessage(history, controller.signal, (text) => {
        reply += text;
        timer ??= window.setTimeout(show, 100);
      });
      // The reply belongs to the chat it was asked in, and is dropped if that request was cancelled.
      if (controller.signal.aborted) throw controller.signal.reason;
      if (!reply.trim()) {
        setError("The AI model returned an empty reply. Please try again.");
        return;
      }
      const answer: Message = { role: "assistant", text: reply.trim(), ...(truncated && { truncated }) };
      const tail = replacement?.question ? [replacement.question, answer] : [answer];
      if (!replaceChatTail(chatId, replacement?.expected ?? input, replacement?.start ?? input.length, tail)) {
        setError("This conversation changed while generating. Try again.");
        return;
      }
      setTrimmedId(context.messages < history.length || context.shortened ? chatId : null);
    } catch (err) {
      if (request.current !== controller) return;
      if (stopped(controller)) {
        // Stopped by the user: keep what was written so far, unless nothing was.
        if (!replacement && reply.trim()) {
          replaceChatTail(chatId, input, input.length, [{ role: "assistant", text: reply.trim(), stopped: true }]);
        }
      } else if (!controller.signal.aborted) {
        // A broken reply is never saved; the question stays and can be asked again.
        setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      }
    } finally {
      window.clearTimeout(timer);
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
        setDraft(null);
      }
    }
  }

  // Remembered, so a reload opens the same chat (or the welcome screen after New Chat).
  function setActiveId(id: string | null) {
    setPickedId(id);
    saveLastId(id);
  }

  // The request is cleaned up in send(), so a new message can't be sent before the stopped reply is saved.
  function stop() {
    request.current?.abort(stopReason);
  }

  function cancel() {
    request.current?.abort();
    request.current = null;
    setBusy(false);
    setDraft(null);
    setError(null);
    setEdit(null);
  }

  function closeMenu() {
    setMenuOpen(false);
    menuButton.current?.focus();
  }

  // The chat is only created and saved once the first message is sent.
  function newChat() {
    cancel();
    setActiveId(null);
    if (menuOpen) closeMenu();
    atBottom.current = true;
  }

  function openChat(id: string) {
    if (id !== activeId) {
      cancel();
      setActiveId(id);
      atBottom.current = true;
    }
    if (menuOpen) closeMenu();
  }

  function handleScroll() {
    const view = scrollRef.current;
    if (view) atBottom.current = view.scrollHeight - view.scrollTop - view.clientHeight < 80;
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
        onClose={closeMenu}
        onNewChat={newChat}
        onOpenChat={openChat}
        onRename={renameChat}
        onDelete={removeChat}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-line px-4 md:hidden">
          <button
            ref={menuButton}
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            aria-expanded={menuOpen}
            aria-controls="chat-sidebar"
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

        <div ref={scrollRef} onScroll={handleScroll} className="flex-1 overflow-y-auto">
          {messages.length === 0 ? (
            <Welcome onPick={send} />
          ) : (
            <ul className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-8 sm:px-6">
              {messages.map((message, index) =>
                message.role === "user" ? (
                  <li key={index} className="flex max-w-[85%] flex-col items-end self-end">
                    {editing && edit.index === index ? (
                      <EditMessage text={edit.expected[index].text} onSave={resendEdit} onCancel={closeEdit} />
                    ) : <p
                      dir="auto"
                      className="max-w-full whitespace-pre-wrap break-words rounded-2xl bg-surface px-4 py-2.5 leading-7"
                    >
                      {message.text}
                    </p>}
                    <div className="mt-1 -mr-2 flex">
                      <CopyButton text={message.text} label="Copy message" />
                      {active && index === editableIndex && (
                        <button
                          ref={editButton}
                          type="button"
                          disabled={busy}
                          aria-disabled={editing}
                          onClick={() => { if (!editing) setEdit({ chatId: active.id, index, expected: messages }); }}
                          className={copyButtonStyle + " disabled:opacity-40 aria-disabled:opacity-40"}
                        >
                          Edit
                        </button>
                      )}
                    </div>
                  </li>
                ) : (
                  <li key={index} className="flex gap-4">
                    <Avatar />
                    <div className="min-w-0 flex-1 pt-0.5">
                      <Markdown text={message.text} copy>
                        {index === messages.length - 1 && messages[index - 1]?.role === "user" && (
                          <button type="button" disabled={busy || editing} onClick={regenerate} className={copyButtonStyle + " disabled:opacity-40"}>
                            Regenerate
                          </button>
                        )}
                        {/* A reply has one label; the user's Stop wins if both are set. */}
                        {message.stopped ? (
                          <span className="rounded-full border border-line px-2 py-0.5 text-xs text-muted">Stopped</span>
                        ) : (
                          message.truncated && (
                            <span className="rounded-full border border-line px-2 py-0.5 text-xs text-muted">Cut off</span>
                          )
                        )}
                      </Markdown>
                    </div>
                  </li>
                ),
              )}
              {busy &&
                (draft === null ? (
                  <li className="flex gap-4" aria-live="polite">
                    <Avatar />
                    <p className="animate-pulse pt-0.5 leading-7 text-muted">Thinking…</p>
                  </li>
                ) : (
                  <li className="flex gap-4" aria-busy="true">
                    <Avatar />
                    <div className="min-w-0 flex-1 pt-0.5">
                      <Markdown text={draft} />
                    </div>
                  </li>
                ))}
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
        {cutOff && (
          <p role="status" className="mx-auto w-full max-w-3xl px-4 pb-2 text-center text-xs leading-5 text-muted sm:px-6">
            This reply reached the length limit and is incomplete. Ask A.I. FARID to continue.
          </p>
        )}
        {active && trimmedId === active.id && (
          <p role="status" className="mx-auto w-full max-w-3xl px-4 pb-2 text-center text-xs leading-5 text-muted sm:px-6">
            This chat is long: A.I. FARID only sees part of the earlier messages.
          </p>
        )}
        <Suspense>
          <Composer onSend={send} onStop={stop} busy={busy} editing={editing} />
        </Suspense>
      </main>
    </div>
  );
}

function Avatar() {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-line">
      <Image src="/logo-mark.png" alt="" width={349} height={344} className="h-3.5 w-auto invert-(--logo-invert)" />
    </span>
  );
}

function Welcome({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="mx-auto flex h-full w-full max-w-3xl flex-col items-center justify-center px-6 py-12 text-center">
      <Image src="/logo-mark.png" alt="" width={349} height={344} className="h-10 w-auto invert-(--logo-invert)" />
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
