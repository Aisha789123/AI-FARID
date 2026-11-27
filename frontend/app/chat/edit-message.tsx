import { useState } from "react";
import { maxUserLength } from "@/lib/api";
import { copyButtonStyle } from "./copy-button";

export default function EditMessage({ text, onSave, onCancel }: {
  text: string;
  onSave: (text: string) => void;
  onCancel: () => void;
}) {
  const [input, setInput] = useState(text);
  const clean = input.trim();
  const valid = clean.length > 0 && clean.length <= maxUserLength && clean !== text;

  return (
    <form
      className="w-full rounded-2xl border border-line bg-background p-2 focus-within:border-muted"
      onSubmit={(event) => { event.preventDefault(); if (valid) onSave(clean); }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
        event.stopPropagation();
        onCancel();
      }}
    >
      <textarea
        aria-label="Edit message"
        autoFocus
        dir="auto"
        rows={3}
        maxLength={maxUserLength}
        value={input}
        onChange={(event) => setInput(event.target.value)}
        className="field-sizing-content max-h-48 w-full resize-y rounded-md bg-transparent px-2 py-1 leading-6 focus-visible:outline-2"
      />
      <div className="flex flex-wrap justify-end gap-1">
        <button type="button" onClick={onCancel} className={copyButtonStyle}>Cancel</button>
        <button type="submit" disabled={!valid} className={copyButtonStyle + " disabled:opacity-40"}>Save and resend</button>
      </div>
    </form>
  );
}
