import { useSyncExternalStore } from "react";

export const enterToSendKey = "ai-farid:enter-to-send";
const listeners = new Set<() => void>();
let enterToSend: boolean | undefined;

export function parseEnterToSend(value: unknown) {
  return value !== "false";
}

function readEnterToSend() {
  if (enterToSend !== undefined) return enterToSend;
  try {
    return enterToSend = parseEnterToSend(localStorage.getItem(enterToSendKey));
  } catch {
    return true;
  }
}

function publish(value: boolean) {
  enterToSend = value;
  listeners.forEach((listener) => listener());
}

function handleStorage(event: StorageEvent) {
  if (event.key === enterToSendKey || event.key === null) publish(parseEnterToSend(event.newValue));
}

function subscribe(listener: () => void) {
  if (!listeners.size) {
    try {
      enterToSend = parseEnterToSend(localStorage.getItem(enterToSendKey));
    } catch {
      // Keep an in-memory choice when remounting with storage disabled.
    }
    window.addEventListener("storage", handleStorage);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener("storage", handleStorage);
  };
}

export function setEnterToSend(value: boolean) {
  try {
    localStorage.setItem(enterToSendKey, String(value));
  } catch {
    // The preference still applies until reload when storage is unavailable.
  }
  publish(value);
}

export function useEnterToSend() {
  return useSyncExternalStore(subscribe, readEnterToSend, () => true);
}

export function isSendShortcut(
  event: { key: string; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean; isComposing: boolean },
  enterToSend: boolean,
) {
  return event.key === "Enter" && !event.shiftKey && !event.altKey && !event.isComposing
    && (enterToSend || event.ctrlKey || event.metaKey);
}
