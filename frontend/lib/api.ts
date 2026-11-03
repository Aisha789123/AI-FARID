const apiUrl = process.env.NEXT_PUBLIC_API_URL;

export async function sendMessage(message: string, signal: AbortSignal): Promise<string> {
  let response: Response;
  try {
    response = await fetch(`${apiUrl}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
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
