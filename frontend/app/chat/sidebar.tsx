import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import Brand from "@/components/brand";
import SettingsDialog from "@/components/settings-dialog";
import { downloadChat } from "@/lib/chat-export";
import { groupChats, searchChats, setChatPinned, type Chat } from "@/lib/chats";
import DeleteDialog from "./delete-dialog";

function localDay() {
  return new Date().setHours(0, 0, 0, 0);
}

const prerenderDay = () => null;

function subscribeToLocalDay(onChange: () => void) {
  let timer: number;

  function refresh() {
    window.clearTimeout(timer);
    const nextMidnight = new Date().setHours(24, 0, 0, 0);
    timer = window.setTimeout(refresh, Math.max(1, nextMidnight - Date.now()));
    onChange();
  }

  refresh();
  window.addEventListener("focus", refresh);
  document.addEventListener("visibilitychange", refresh);
  return () => {
    window.clearTimeout(timer);
    window.removeEventListener("focus", refresh);
    document.removeEventListener("visibilitychange", refresh);
  };
}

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
  const [query, setQuery] = useState("");
  const [actionsId, setActionsId] = useState<string | null>(null);
  const newChatButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const results = useMemo(() => searchChats(chats, query), [chats, query]);
  // The static shell and first hydration pass have no browser-local date.
  const day = useSyncExternalStore(subscribeToLocalDay, localDay, prerenderDay);
  const groups = useMemo(() => day === null ? [] : groupChats(results, new Date(day)), [day, results]);

  useEffect(() => {
    if (open) closeButton.current?.focus();
  }, [open]);

  function clearSearch() {
    setQuery("");
    setActionsId(null);
    searchInput.current?.focus();
  }

  function confirmDelete() {
    if (!deleting) return;
    onDelete(deleting.id);
    setDeleting(null);
    requestAnimationFrame(() => newChatButton.current?.focus());
  }

  return (
    <>
      {open && (
        <div onClick={onClose} className="fixed inset-0 z-20 bg-black/40 md:hidden" aria-hidden />
      )}
      <aside
        id="chat-sidebar"
        aria-label="Chat sidebar"
        className={`fixed inset-y-0 left-0 z-30 flex w-72 max-w-full flex-col border-r border-line bg-panel transition-transform duration-200 md:visible md:static md:w-64 md:translate-x-0 ${
          open ? "visible translate-x-0" : "invisible -translate-x-full"
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between px-5">
          <Brand />
          <button
            ref={closeButton}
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
          <div className="relative mt-3">
            <input
            ref={searchInput}
            type="search"
            spellCheck={false}
            value={query}
            onChange={(event) => {
              setQuery(event.currentTarget.value);
              setActionsId(null);
            }}
            onKeyDown={(event) => {
              if (event.key !== "Escape" || !query || event.nativeEvent.isComposing) return;
              event.stopPropagation();
              event.preventDefault();
              clearSearch();
            }}
            placeholder="Search chats"
            aria-label="Search chats by title or message"
            dir="auto"
            className="w-full rounded-lg border border-line bg-background px-3 py-2 pr-10 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label="Clear chat search"
                className="absolute inset-y-0 right-0.5 my-auto flex size-8 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-foreground focus-visible:outline-2"
              >
                <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                  <path d="m4 4 8 8m0-8-8 8" strokeLinecap="round" />
                </svg>
              </button>
            )}
          </div>
        </div>

        <nav aria-label="Chats" className="mt-3 min-h-0 flex-1 overflow-y-auto px-3">
          {results.length === 0 ? (
            <p role="status" className="px-3 py-2 text-sm text-muted">
              {chats.length ? "No chats match your search." : "No chats yet. Start a new chat to begin."}
            </p>
          ) : (
            <ul className="flex flex-col gap-0.5 pb-3">
              {/* Keep rows under the same parent when they change groups, so focus and edits survive moves. */}
              {groups.flatMap(([label, entries]) => [
                <li key={`group:${label}`}>
                  <h2 className="px-3 pb-1 pt-3 text-xs font-medium text-muted">{label}</h2>
                </li>,
                ...entries.map((chat) => (
                  <ChatItem
                    key={`chat:${chat.id}`}
                    chat={chat}
                    active={chat.id === activeId}
                    actionsOpen={actionsId === chat.id}
                    onToggleActions={(show) => setActionsId((id) => show ? chat.id : id === chat.id ? null : id)}
                    onOpen={onOpenChat}
                    onRename={onRename}
                    onDelete={setDeleting}
                    focusSearch={() => searchInput.current?.focus()}
                  />
                )),
              ])}
            </ul>
          )}
        </nav>

        <div className="shrink-0 border-t border-line px-5 py-4">
          <SettingsDialog />
          <p className="mt-2 text-xs leading-5 text-muted">
            Chats are saved in this browser only. A.I. FARID can make mistakes. Check important information.
          </p>
        </div>
      </aside>

      <DeleteDialog chat={deleting} onCancel={() => setDeleting(null)} onConfirm={confirmDelete} />
    </>
  );
}

type ItemProps = {
  chat: Chat;
  active: boolean;
  actionsOpen: boolean;
  onToggleActions: (show: boolean) => void;
  onOpen: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (chat: Chat) => void;
  focusSearch: () => void;
};

const actionStyle = "block w-full rounded-md px-2 py-1.5 text-start hover:bg-surface focus-visible:bg-surface";

function ChatItem({ chat, active, actionsOpen, onToggleActions, onOpen, onRename, onDelete, focusSearch }: ItemProps) {
  const [editing, setEditing] = useState(false);
  const actionsButton = useRef<HTMLButtonElement>(null);
  const actionsPanel = useId();

  function finish(title?: string, restoreFocus = false) {
    if (title !== undefined) onRename(chat.id, title);
    setEditing(false);
    if (restoreFocus) requestAnimationFrame(() => {
      if (actionsButton.current) actionsButton.current.focus();
      else focusSearch();
    });
  }

  function handleRenameKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || (event.key !== "Enter" && event.key !== "Escape")) return;
    event.preventDefault();
    event.stopPropagation();
    finish(event.key === "Enter" ? event.currentTarget.value : undefined, true);
  }

  function closeActions() {
    actionsButton.current?.focus();
    onToggleActions(false);
  }

  if (editing) {
    return (
      <li>
        <input
          autoFocus
          defaultValue={chat.title}
          dir="auto"
          aria-label="Chat name"
          onFocus={(event) => event.currentTarget.select()}
          onKeyDown={handleRenameKey}
          onBlur={(event) => finish(event.currentTarget.value)}
          className="w-full rounded-lg border border-muted bg-background px-3 py-2 text-sm outline-none"
        />
      </li>
    );
  }

  return (
    <li
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) onToggleActions(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !actionsOpen) return;
        event.stopPropagation();
        closeActions();
      }}
      className={`rounded-lg transition-colors ${active ? "bg-surface" : "hover:bg-surface/70"}`}
    >
      <div className="flex items-center pe-1">
        <button
          type="button"
          onClick={() => {
            onToggleActions(false);
            onOpen(chat.id);
          }}
          aria-current={active ? "page" : undefined}
          title={chat.title}
          className={`min-w-0 flex-1 truncate px-3 py-2 text-start text-sm ${active ? "font-medium" : "text-foreground/80"}`}
        >
          <bdi>{chat.title}</bdi>
        </button>
        <button
          ref={actionsButton}
          type="button"
          onClick={() => onToggleActions(!actionsOpen)}
          aria-label={`Actions for ${chat.title}`}
          aria-expanded={actionsOpen}
          aria-controls={actionsPanel}
          className="flex size-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-background hover:text-foreground"
        >
          <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor" className="size-4">
            <circle cx="3" cy="8" r="1" />
            <circle cx="8" cy="8" r="1" />
            <circle cx="13" cy="8" r="1" />
          </svg>
        </button>
      </div>
      <div id={actionsPanel} hidden={!actionsOpen} className="mx-2 mb-2 rounded-lg border border-line bg-background p-1 text-sm">
        <button type="button" className={actionStyle} onClick={() => {
          setChatPinned(chat.id, chat.pinned !== true);
          onToggleActions(false);
          // Moving the row to another group can blur its focused control.
          requestAnimationFrame(() => actionsButton.current?.focus());
        }}>
          {chat.pinned === true ? "Unpin" : "Pin"}
        </button>
        <button type="button" className={actionStyle} onClick={() => {
          onToggleActions(false);
          setEditing(true);
        }}>
          Rename
        </button>
        {actionsOpen && (
          <details>
            <summary className={actionStyle + " cursor-pointer"}>Export</summary>
            <div className="ps-3">
              <button type="button" className={actionStyle} onClick={() => { downloadChat(chat, "md"); closeActions(); }}>
                Markdown (.md)
              </button>
              <button type="button" className={actionStyle} onClick={() => { downloadChat(chat, "txt"); closeActions(); }}>
                Plain text (.txt)
              </button>
            </div>
          </details>
        )}
        <button type="button" className={actionStyle} onClick={() => {
          closeActions();
          onDelete(chat);
        }}>
          Delete
        </button>
      </div>
    </li>
  );
}
