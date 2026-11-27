"use client";

import { useId, useRef, useSyncExternalStore } from "react";
import { appearanceStyleId, applyTheme, changedTheme, readTheme, saveTheme, type ThemePreference } from "../lib/appearance";
import { setEnterToSend, useEnterToSend } from "../lib/chat-preferences";

let preference: ThemePreference | undefined;
const listeners = new Set<() => void>();

function getPreference() {
  return preference ??= readTheme({ getItem: (key) => window.localStorage.getItem(key) });
}

const defaultPreference = () => "system" as const;

function applyPreference(value: ThemePreference) {
  preference = value;
  const style = document.getElementById(appearanceStyleId) as HTMLStyleElement | null;
  const rule = style?.sheet?.cssRules[0];
  if (rule instanceof CSSMediaRule) applyTheme(rule, value);
  listeners.forEach((listener) => listener());
}

function syncPreference(event: StorageEvent) {
  const value = changedTheme(event);
  if (value) applyPreference(value);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", syncPreference);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener("storage", syncPreference);
  };
}

function savePreference(value: ThemePreference) {
  saveTheme({ setItem: (key, preference) => window.localStorage.setItem(key, preference) }, value);
  applyPreference(value);
}

const appearanceOptions = [
  { value: "light", label: "Light", icon: "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z" },
  { value: "dark", label: "Dark", icon: "M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z" },
  { value: "system", label: "System", icon: "M3 4h18v12H3zM12 16v4m-4 0h8" },
] as const;

export default function SettingsDialog() {
  const theme = useSyncExternalStore(subscribe, getPreference, defaultPreference);
  const enterToSend = useEnterToSend();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  function open() {
    dialog.current?.showModal();
    dialog.current?.querySelector<HTMLInputElement>("input:checked")?.focus();
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="dialog"
        onClick={open}
        className="inline-flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-muted hover:bg-surface hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
          <path d="M10 3h4l.7 2.5 2 .9L19 5.2l2 3.5-1.7 1.9v2.8l1.7 1.9-2 3.5-2.3-1.2-2 .9L14 21h-4l-.7-2.5-2-.9L5 18.8l-2-3.5 1.7-1.9v-2.8L3 8.7l2-3.5 2.3 1.2 2-.9L10 3Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
        Settings
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onClose={() => trigger.current?.focus()}
        onKeyDown={(event) => { if (event.key === "Escape") event.stopPropagation(); }}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-2xl border border-line bg-background p-5 text-foreground shadow-2xl backdrop:bg-black/60 sm:p-6"
      >
        <div className="flex items-center justify-between">
          <h2 id={titleId} className="text-lg font-semibold tracking-tight">Settings</h2>
          <button
            type="button"
            aria-label="Close settings"
            onClick={() => dialog.current?.close()}
            className="grid size-8 place-items-center rounded-md text-muted hover:bg-surface hover:text-foreground focus-visible:outline-2"
          >
            <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <path d="m4 4 8 8m0-8-8 8" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <fieldset className="mt-5 min-w-0" aria-describedby={descriptionId}>
          <legend className="text-sm font-medium">Appearance</legend>
          <p id={descriptionId} className="mt-1 text-sm text-muted">Choose a theme or follow your device setting.</p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {appearanceOptions.map(({ value, label, icon }) => (
              <label key={value} className="cursor-pointer">
                <input
                  type="radio"
                  name={titleId}
                  value={value}
                  checked={theme === value}
                  onChange={() => savePreference(value)}
                  className="peer sr-only"
                />
                <span className="flex flex-col items-center gap-1.5 rounded-lg border border-line px-1 py-3 text-sm text-muted hover:bg-surface peer-checked:border-foreground peer-checked:bg-surface peer-checked:text-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2">
                  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={icon} />
                  </svg>
                  {label}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="mt-5 flex cursor-pointer items-center justify-between gap-3 border-t border-line pt-4 text-sm">
          <span>Press Enter to send messages</span>
          <input
            type="checkbox"
            checked={enterToSend}
            onChange={(event) => setEnterToSend(event.currentTarget.checked)}
            className="size-4 shrink-0 accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2"
          />
        </label>
        <p className="mt-3 text-xs leading-5 text-muted">Chat history and preferences are saved in this browser.</p>
      </dialog>
    </>
  );
}
