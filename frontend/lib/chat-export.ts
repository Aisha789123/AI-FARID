import type { Chat } from "./chats";

export type ExportFormat = "md" | "txt";

function safeFileName(title: string) {
  const clean = Array.from(title.normalize("NFC")
    .replace(/[<>:"/\\|?*\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, "-")
    .trim()).slice(0, 80).join("").replace(/^[. ]+|[. ]+$/g, "");
  const reserved = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i;
  return clean && !reserved.test(clean) ? clean : "conversation";
}

export function formatChatExport(chat: Pick<Chat, "title" | "messages">, format: ExportFormat) {
  const title = chat.title.trim().replace(/\s+/gu, " ") || "Conversation";
  const heading = format === "md" ? "# " + title.replace(/[\\`*_{}\[\]()<>#+!|]/g, "\\$&") : title;
  const messages = chat.messages.map(({ role, text }) => {
    const speaker = role === "user" ? "User" : "Assistant";
    return (format === "md" ? "## " + speaker : speaker + ":") + "\n\n" + text;
  });
  return {
    filename: safeFileName(title) + "." + format,
    text: [heading, ...messages].join("\n\n") + "\n",
    type: format === "md" ? "text/markdown;charset=utf-8" : "text/plain;charset=utf-8",
  };
}

export function downloadChat(chat: Chat, format: ExportFormat) {
  const { filename, text, type } = formatChatExport(chat, format);
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    // Let the browser start consuming the URL before releasing it.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
