import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";

type Props = {
  onSend: (text: string) => void;
  busy: boolean;
};

export default function Composer({ onSend, busy }: Props) {
  // Links like /chat?q=... prefill the message without sending it.
  const question = useSearchParams().get("q")?.slice(0, 4000) ?? "";
  const [input, setInput] = useState(question);
  const field = useRef<HTMLTextAreaElement>(null);
  const canSend = input.trim() !== "" && !busy;

  useEffect(() => {
    if (!question || !field.current) return;
    field.current.focus();
    field.current.setSelectionRange(question.length, question.length);
  }, [question]);

  function send() {
    if (!canSend) return;
    onSend(input.trim());
    setInput("");
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    send();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // isComposing: don't send while an IME (e.g. for Chinese or Japanese) is still composing a word.
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto w-full max-w-3xl px-4 pb-4 sm:px-6 sm:pb-6">
      <div className="flex items-end gap-2 rounded-3xl border border-line bg-background p-2 shadow-sm transition-colors focus-within:border-muted">
        <textarea
          ref={field}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Message A.I. FARID"
          aria-label="Message"
          rows={1}
          className="field-sizing-content max-h-48 min-h-10 flex-1 resize-none bg-transparent px-3 py-2 leading-6 outline-none placeholder:text-muted"
        />
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send message"
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-foreground text-background transition-opacity hover:opacity-85 disabled:opacity-25"
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" className="size-4">
            <path d="M8 13V3M4 7l4-4 4 4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
      <p className="mt-2 hidden text-center text-xs text-muted sm:block">
        Enter to send · Shift + Enter for a new line
      </p>
    </form>
  );
}
