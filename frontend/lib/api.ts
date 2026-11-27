const apiUrl = process.env.NEXT_PUBLIC_API_URL;

// The backend applies the same limits.
const maxMessages = 20;
export const maxUserLength = 4000;
const maxReplyLength = 16000;

const connectionLost = "The connection to the A.I. FARID server was lost. Please try again.";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

type StreamLine = {
  context_messages?: number;
  context_shortened?: boolean;
  text?: string;
  done?: boolean;
  truncated?: boolean;
  error?: string;
};

// What the model saw: the newest messages that fit in its context, the oldest of them possibly shortened.
export type Context = {
  messages: number;
  shortened: boolean;
};

// truncated: the reply stopped at the model's length limit and is incomplete.
export type Result = {
  context: Context;
  truncated: boolean;
};

// Streams the reply and calls onText for every piece. Resolves only when the reply has ended.
// A stream that ends without {"done": true} was broken off and throws.
export async function streamMessage(
  messages: ChatMessage[],
  signal: AbortSignal,
  onText: (text: string) => void,
): Promise<Result> {
  // A very long saved reply is shortened, so the chat can continue.
  const recent = messages
    .slice(-maxMessages)
    .map((message) =>
      message.role === "assistant" ? { ...message, content: message.content.slice(0, maxReplyLength) } : message,
    );

  let response: Response;
  let timezone: string | undefined;
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    // The backend uses a labeled UTC fallback when the browser has no usable timezone.
  }
  try {
    response = await fetch(`${apiUrl}/chat/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: recent, timezone }),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new Error("Can't reach the A.I. FARID server. Please check that the backend is running.");
  }

  if (!response.ok || !response.body) {
    const data = await response.json().catch(() => null);
    // Validation errors (422) have a list as detail; only show plain backend messages.
    const detail = typeof data?.detail === "string" ? data.detail : null;
    throw new Error(detail ?? "Something went wrong. Please try again.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const context: Context = { messages: recent.length, shortened: false };

  try {
    while (true) {
      let chunk: ReadableStreamReadResult<Uint8Array>;
      try {
        chunk = await reader.read();
      } catch (error) {
        if (signal.aborted) throw error;
        throw new Error(connectionLost);
      }

      // stream: true keeps characters split across chunks intact.
      buffer += decoder.decode(chunk.value, { stream: !chunk.done });
      const lines = buffer.split("\n");
      // The last part may be an unfinished line; it is completed by the next chunk.
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        if (!line.trim()) continue;
        const data = parse(line);
        if (data.error) throw new Error(data.error);
        if (data.context_messages !== undefined) {
          context.messages = data.context_messages;
          context.shortened = data.context_shortened === true;
        }
        if (data.text) onText(data.text);
        if (data.done) {
          // Older backends send no truncated field; anything but true counts as complete.
          return { context, truncated: data.truncated === true };
        }
      }
      if (chunk.done) throw new Error(connectionLost);
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
}

function parse(line: string): StreamLine {
  try {
    const data: StreamLine | null = JSON.parse(line);
    if (!data || typeof data !== "object" || Array.isArray(data)
      || ("text" in data && typeof data.text !== "string")
      || ("error" in data && typeof data.error !== "string")
      || ("done" in data && typeof data.done !== "boolean")
      || ("context_messages" in data && (typeof data.context_messages !== "number"
        || !Number.isInteger(data.context_messages) || data.context_messages < 1))) {
      throw new Error(connectionLost);
    }
    return data;
  } catch {
    throw new Error(connectionLost);
  }
}
