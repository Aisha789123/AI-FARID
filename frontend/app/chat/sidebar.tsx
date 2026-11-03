import Brand from "@/components/brand";

type Props = {
  open: boolean;
  onClose: () => void;
  onNewChat: () => void;
};

export default function Sidebar({ open, onClose, onNewChat }: Props) {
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
        <div className="flex h-16 items-center justify-between px-5">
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

        <div className="px-3">
          <button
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

        <p className="mt-auto px-5 py-5 text-xs leading-5 text-muted">
          Preview version. Replies are examples until the AI is connected.
        </p>
      </aside>
    </>
  );
}
