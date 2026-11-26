import { useId, useRef, useState } from "react";
import { CopyIcon, copyButtonStyle, useClipboardFeedback } from "./copy-button";

type Props = {
  markdown: string;
  formatted: () => { text: string; html: string };
};

const optionStyle = "block w-full rounded-md px-3 py-2 text-start text-xs hover:bg-surface focus-visible:outline-2";

export default function ResponseCopy({ markdown, formatted }: Props) {
  const [open, setOpen] = useState(false);
  const optionsId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const { copy, caption, copied } = useClipboardFeedback();

  function closeOptions() {
    trigger.current?.focus();
    setOpen(false);
  }

  return (
    <div
      className="relative inline-flex items-center"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          event.stopPropagation();
          closeOptions();
        }
      }}
    >
      <button type="button" onClick={() => void copy(formatted)} aria-label="Copy formatted response" className={copyButtonStyle}>
        <CopyIcon copied={copied} />
        Copy
      </button>
      <button
        ref={trigger}
        type="button"
        aria-label="Copy options"
        aria-expanded={open}
        aria-controls={optionsId}
        onClick={() => setOpen(!open)}
        className="grid size-7 place-items-center rounded-md text-muted hover:bg-surface hover:text-foreground focus-visible:outline-2"
      >
        <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div id={optionsId} hidden={!open} className="absolute bottom-full left-0 z-10 mb-1 w-40 rounded-lg border border-line bg-panel p-1 text-foreground shadow-lg">
        <button type="button" className={optionStyle} onClick={() => { void copy(formatted); closeOptions(); }}>Copy formatted text</button>
        <button type="button" className={optionStyle} onClick={() => { void copy(() => ({ text: markdown })); closeOptions(); }}>Copy as Markdown</button>
      </div>
      <span role="status" className="px-1 text-xs text-muted empty:p-0">{caption}</span>
    </div>
  );
}
