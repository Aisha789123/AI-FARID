import { useRef, useState, type KeyboardEvent } from "react";
import Brand from "@/components/brand";
import type { Chat } from "@/lib/chats";
import DeleteDialog from "./delete-dialog";

type Props = {
  open: boolean;
  chats: Chat[];
  activeId: string | null;
  onClose: () => void;
  onNewChat: () => void;
  onOpenChat: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
};

export default function Sidebar({ open, chats, activeId, onClose, onNewChat, onOpenChat, onRename, onDelete }: Props) {
  const [deleting, setDeleting] = useState<Chat | null>(null);
  const newChatButton = useRef<HTMLButtonElement>(null);

  function confirmDelete() {
    if (!deleting) return;
    onDelete(deleting.id);
    setDeleting(null);
    // The focused delete button is gone now; move focus somewhere useful.
    requestAnimationFrame(() => newChatButton.current?.focus());
  }

  return (
    <>
      {open && (
        <div onClick={onClose} className="fixed inset-0 z-20 bg-black/40 md:hidden" aria-hidden />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-72 flex-col border-r border-line bg-panel transition-transform duration-200 md:static md:w-64 md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between px-5">
          <Brand />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="rounded-lg p-1.5 text-muted hover:bg-surface hover:text-foreground md:hidden"
          >
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-4">
              <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="shrink-0 px-3">
          <button
            ref={newChatButton}
            type="button"
            onClick={onNewChat}
            className="flex w-full items-center gap-2.5 rounded-xl border border-line bg-background px-3.5 py-2.5 text-sm font-medium transition-colors hover:bg-surface"
          >
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-4">
              <path d="M8 3v10M3 8h10" strokeLinecap="round" />
            </svg>
            New Chat
          </button>
        </div>

        <nav aria-label="Chats" className="mt-6 min-h-0 flex-1 overflow-y-auto px-3">
          {chats.length > 0 && (
            <>
              <h2 className="px-3 pb-2 text-xs font-medium text-muted">Chats</h2>
              <ul className="flex flex-col gap-0.5 pb-3">
                {chats.map((chat) => (
                  <ChatItem
                    key={chat.id}
                    chat={chat}
                    active={chat.id === activeId}
                    onOpen={onOpenChat}
                    onRename={onRename}
                    onDelete={setDeleting}
                  />
                ))}
              </ul>
            </>
          )}
        </nav>

        <p className="shrink-0 border-t border-line px-5 py-4 text-xs leading-5 text-muted">
          Chats are saved in this browser only. A.I. FARID can make mistakes. Check important information.
        </p>
      </aside>

      <DeleteDialog chat={deleting} onCancel={() => setDeleting(null)} onConfirm={confirmDelete} />
    </>
  );
}

type ItemProps = {
  chat: Chat;
  active: boolean;
  onOpen: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (chat: Chat) => void;
};

function ChatItem({ chat, active, onOpen, onRename, onDelete }: ItemProps) {
  const [editing, setEditing] = useState(false);
  const renameButton = useRef<HTMLButtonElement>(null);

  function finish(title: string) {
    onRename(chat.id, title);
    setEditing(false);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || (event.key !== "Enter" && event.key !== "Escape")) return;
    event.preventDefault();
    // Keeps the page's Escape handler from also closing the mobile menu.
    event.stopPropagation();
    // Restoring the old title first turns the blur that follows into a no-op.
    if (event.key === "Escape") event.currentTarget.value = chat.title;
    finish(event.currentTarget.value);
    requestAnimationFrame(() => renameButton.current?.focus());
  }

  if (editing) {
    return (
      <li>
        <input
          autoFocus
          defaultValue={chat.title}
          maxLength={80}
          aria-label="Chat name"
          onFocus={(event) => event.currentTarget.select()}
          onKeyDown={handleKeyDown}
          onBlur={(event) => finish(event.currentTarget.value)}
          className="w-full rounded-lg border border-muted bg-background px-3 py-2 text-sm outline-none"
        />
      </li>
    );
  }

  return (
    <li
      className={`group flex items-center rounded-lg transition-colors ${
        active ? "bg-surface" : "hover:bg-surface/70"
      }`}
    >
      <button
        type="button"
        onClick={() => onOpen(chat.id)}
        aria-current={active ? "page" : undefined}
        title={chat.title}
        className={`min-w-0 flex-1 truncate px-3 py-2 text-left text-sm ${active ? "font-medium" : "text-foreground/80"}`}
      >
        {chat.title}
      </button>
      {/* Always visible on touch screens; on devices with a mouse only on hover or keyboard focus. */}
      <div className="flex shrink-0 pr-1 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100">
        <button
          ref={renameButton}
          type="button"
          onClick={() => setEditing(true)}
          aria-label={`Rename chat: ${chat.title}`}
          className="rounded-md p-1.5 text-muted hover:bg-background hover:text-foreground"
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-3.5">
            <path d="M10.5 3l2.5 2.5L6 12.5H3.5V10L10.5 3z" strokeLinejoin="round" />
          </svg>
        </button>
        <button
          type="button"
          onClick={() => onDelete(chat)}
          aria-label={`Delete chat: ${chat.title}`}
          className="rounded-md p-1.5 text-muted hover:bg-background hover:text-foreground"
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-3.5">
            <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 8.5h6l.5-8.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
    </li>
  );
}
