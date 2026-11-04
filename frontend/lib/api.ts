const apiUrl = process.env.NEXT_PUBLIC_API_URL;

// The backend applies the same limit.
const maxMessages = 20;

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export async function sendMessage(messages: ChatMessage[], signal: AbortSignal): Promise<string> {
  let response: Response;
  try {
    response = await fetch(`${apiUrl}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: messages.slice(-maxMessages) }),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new Error("Can't reach the A.I. FARID server. Please check that the backend is running.");
  }

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    // Validation errors (422) have a list as detail; only show plain backend messages.
    const detail = typeof data?.detail === "string" ? data.detail : null;
    throw new Error(detail ?? "Something went wrong. Please try again.");
  }

  const data: { reply: string } = await response.json();
  return data.reply;
}
