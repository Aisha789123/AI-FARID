import { useEffect, useRef, useState } from "react";
import { writeClipboard } from "../../lib/clipboard";

type Props = {
  text: string;
  label: string;
};

export const copyButtonStyle = "flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted transition-colors hover:bg-foreground/5 hover:text-foreground focus-visible:outline-2";

export function useClipboardFeedback() {
  const [status, setStatus] = useState<"idle" | "copied" | "fallback" | "failed">("idle");
  const timer = useRef<number>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy(content: () => { text: string; html?: string }) {
    try {
      const { text, html } = content();
      const result = await writeClipboard(navigator.clipboard, text, html);
      setStatus(result === "fallback" ? "fallback" : "copied");
    } catch {
      setStatus("failed");
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus("idle"), 3000);
  }

  const caption = status === "copied" ? "Copied" : status === "fallback" ? "Copied as plain text" : status === "failed" ? "Copy failed" : "";
  return { copy, caption, copied: status === "copied" };
}

export function CopyIcon({ copied }: { copied: boolean }) {
  return (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-3.5" aria-hidden>
        {copied ? (
          <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <>
            <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
            <path d="M10.5 3.5v-.5A1.5 1.5 0 009 1.5H4A1.5 1.5 0 002.5 3v5A1.5 1.5 0 004 9.5h.5" />
          </>
        )}
      </svg>
  );
}

export default function CopyButton({ text, label }: Props) {
  const { copy, caption, copied } = useClipboardFeedback();
  return (
    <button type="button" onClick={() => void copy(() => ({ text }))} aria-label={label} className={copyButtonStyle}>
      <CopyIcon copied={copied} />
      <span aria-live="polite">{caption || "Copy"}</span>
    </button>
  );
}
