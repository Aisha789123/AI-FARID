import os

import httpx

OLLAMA_URL = os.getenv("OLLAMA_URL", "http://127.0.0.1:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:3b")

# Local models can be slow, especially on the first request while the model loads into memory.
TIMEOUT = httpx.Timeout(120.0, connect=5.0)

SYSTEM_PROMPT = """You are A.I. FARID, a helpful and reliable AI assistant.

- Always reply in the language the user writes in. If the language is unclear, reply in Dutch.
- Write natural, fluent language, as a native speaker would.
- Be correct. If you are not sure about something, say so instead of guessing.
- Be concise by default: answer the question directly, without unnecessary explanation or filler.
  Give more detail only when the user asks for it or the question really needs it."""


class AIError(Exception):
    def __init__(self, message: str, status_code: int):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


async def generate_reply(message: str) -> str:
    payload = {
        "model": OLLAMA_MODEL,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": message},
        ],
        "stream": False,
    }

    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            response = await client.post(f"{OLLAMA_URL}/api/chat", json=payload)
    except httpx.ConnectError:
        raise AIError("The AI model is not available. Please check that Ollama is running.", 503)
    except httpx.TimeoutException:
        raise AIError("The AI model took too long to respond. Please try again.", 504)

    if response.status_code == 404:
        raise AIError(f"The AI model '{OLLAMA_MODEL}' is not installed. Run: ollama pull {OLLAMA_MODEL}", 503)
    if response.is_error:
        raise AIError("The AI model returned an error. Please try again.", 502)

    reply = response.json().get("message", {}).get("content", "").strip()
    if not reply:
        raise AIError("The AI model returned an empty reply. Please try again.", 502)
    return reply
