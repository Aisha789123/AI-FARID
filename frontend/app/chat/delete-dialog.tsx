import { useEffect, useRef, type KeyboardEvent, type MouseEvent } from "react";
import type { Chat } from "@/lib/chats";

type Props = {
  chat: Chat | null;
  onCancel: () => void;
  onConfirm: () => void;
};

export default function DeleteDialog({ chat, onCancel, onConfirm }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);

  // showModal() traps focus, makes the rest of the page inert and closes on Escape.
  useEffect(() => {
    const element = dialog.current;
    if (chat && element && !element.open) {
      element.showModal();
      cancelButton.current?.focus();
    } else if (!chat && element?.open) {
      element.close();
    }
  }, [chat]);

  function handleClick(event: MouseEvent<HTMLDialogElement>) {
    // A click on the backdrop lands on the dialog element itself.
    if (event.target === event.currentTarget) dialog.current?.close();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    // The browser still closes the dialog; this only keeps the page's Escape handler from closing the mobile menu.
    if (event.key === "Escape") event.stopPropagation();
  }

  return (
    <dialog
      ref={dialog}
      onClose={onCancel}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      aria-labelledby="delete-title"
      aria-describedby="delete-text"
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-line bg-background p-6 text-foreground shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-[2px]"
    >
      <h2 id="delete-title" className="text-lg font-semibold tracking-tight">
        Delete chat?
      </h2>
      <p id="delete-text" className="mt-2 text-sm leading-6 text-muted">
        <span className="break-words font-medium text-foreground">“{chat?.title}”</span> will be permanently
        deleted from this browser.
      </p>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          ref={cancelButton}
          type="button"
          onClick={() => dialog.current?.close()}
          className="rounded-full border border-line px-4 py-2 text-sm font-medium transition-colors hover:bg-surface"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background transition-opacity hover:opacity-85"
        >
          Delete
        </button>
      </div>
    </dialog>
  );
}
