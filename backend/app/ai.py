import json
import math
import os
import re
from collections.abc import AsyncGenerator

import httpx

OLLAMA_URL = os.getenv("OLLAMA_URL", "http://127.0.0.1:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen3:4b-instruct-2507-q4_K_M")

# Local models can be slow, especially on the first request while the model loads into memory.
TIMEOUT = httpx.Timeout(120.0, connect=5.0)

# Sent as num_ctx. The same as Ollama's default for this model on a 4 GB GPU; a larger context needs more VRAM.
CONTEXT_TOKENS = 4096
# Kept free for the reply and sent as num_predict, the most tokens a reply can have. The rest of the prompt
# is estimated (see estimate_tokens), so it very likely fits in what is left, but that isn't guaranteed.
REPLY_TOKENS = 1024
# Chat template tokens around each message: <|im_start|>role ... <|im_end|>.
MESSAGE_OVERHEAD = 8

SYSTEM_PROMPT = """You are A.I. FARID, a helpful and reliable AI assistant.

- Always reply in the language the user writes in. If the language is unclear, reply in Dutch.
- Write natural, fluent language, as a native speaker would.
- Be correct. If you are not sure about something, say so instead of guessing.
- Use the runtime clock for current date and time. If it is unavailable or the user's timezone is unknown, do not guess missing local details.
- Do not guess recent events. Say when you do not know.
- Be concise by default: answer the question directly, without unnecessary explanation or filler.
  Give more detail only when the user asks for it or the question really needs it."""


class AIError(Exception):
    def __init__(self, message: str, status_code: int):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def char_tokens(char: str) -> float:
    code = ord(char)
    if char.isascii() and char.isdigit():
        return 1
    if code < 0x80:
        return 0.4
    # Accented Latin letters and Arabic script (Urdu).
    if code < 0x250 or 0x600 <= code < 0x780 or 0xFB50 <= code < 0xFF00:
        return 1
    return 2


def estimate_tokens(text: str) -> int:
    """Estimate the token count on the high side; Ollama has no endpoint to count tokens.

    Calibrated on 32 real counts (Dutch, English, Urdu, code, emoji): never below the real count,
    on average about 1.4 times too high. Each digit is a separate token for this model.
    """
    return math.ceil(sum(char_tokens(char) for char in text)) + MESSAGE_OVERHEAD


def fit_context(messages: list[dict[str, str]], prompt: str = SYSTEM_PROMPT) -> tuple[list[dict[str, str]], bool]:
    """Keep the newest messages that fit in the context, with room for the system prompt and the reply.

    The newest message is always kept whole. The first older message that doesn't fit is shortened
    (start and end kept), and everything before it is left out. Returns the messages and whether one was shortened.
    """
    budget = CONTEXT_TOKENS - REPLY_TOKENS - estimate_tokens(prompt)
    *older, newest = messages
    cost = estimate_tokens(newest["content"])
    if cost > budget:
        raise AIError("Your message is too long for the AI model to read at once. Please shorten it.", 413)
    kept = [newest]
    budget -= cost

    for message in reversed(older):
        cost = estimate_tokens(message["content"])
        if cost <= budget:
            kept.append(message)
            budget -= cost
            continue
        short = shorten(message["content"], budget)
        if short:
            kept.append({**message, "content": short})
        return kept[::-1], short is not None
    return kept[::-1], False


# A shortened message must keep at least this much of its text, or it is left out.
MIN_PART_TOKENS = 300
OMITTED = "[... content omitted due to context limit ...]"
OMITTED_CODE = "[... content omitted due to context limit; the code before and after this is incomplete ...]"
FENCE = re.compile(r"^\s*```", re.MULTILINE)


def shorten(text: str, budget: int) -> str | None:
    """Keep about the first 2/3 and the last 1/3 of the text that fit in the budget, with a marker in between.

    Cuts at a paragraph, line or word boundary. A cut inside a code block closes and reopens it,
    and the marker then says the code is incomplete, so partial code doesn't look complete.
    """
    # Room for the marker and the code fences that may be added around it.
    room = budget - estimate_tokens(OMITTED_CODE) - 4
    while room >= MIN_PART_TOKENS:
        head_end = cut_forward(text, room * 2 / 3)
        tail_start = max(cut_backward(text, room / 3), head_end)
        head_in_code = in_code(text, head_end)
        tail_in_code = in_code(text, tail_start)
        marker = OMITTED_CODE if head_in_code or tail_in_code else OMITTED
        head = text[:head_end].rstrip() + ("\n```" if head_in_code else "")
        tail = ("```\n" if tail_in_code else "") + text[tail_start:].lstrip()
        short = f"{head}\n\n{marker}\n\n{tail}"
        if estimate_tokens(short) <= budget:
            return short
        room = int(room * 0.9)
    return None


def cut_forward(text: str, tokens: float) -> int:
    """End of the longest start of the text within the token count, moved back to a boundary."""
    end, used = 0, 0.0
    while end < len(text) and used + char_tokens(text[end]) <= tokens:
        used += char_tokens(text[end])
        end += 1
    if end == len(text):
        return end
    for boundary, keep in (("\n\n", 0.7), ("\n", 0.85), (" ", 0.0)):
        found = text.rfind(boundary, 0, end)
        if found > 0 and found >= end * keep:
            return found
    return end


def cut_backward(text: str, tokens: float) -> int:
    """Start of the longest end of the text within the token count, moved forward to a boundary."""
    start, used = len(text), 0.0
    while start > 0 and used + char_tokens(text[start - 1]) <= tokens:
        start -= 1
        used += char_tokens(text[start])
    if start == 0:
        return start
    for boundary, keep in (("\n\n", 0.3), ("\n", 0.15), (" ", 1.0)):
        found = text.find(boundary, start)
        if found != -1 and found - start <= (len(text) - start) * keep:
            return found + len(boundary)
    return start


def in_code(text: str, index: int) -> bool:
    # An odd number of ``` fences before this point means it is inside a code block.
    return len(FENCE.findall(text, 0, index)) % 2 == 1


def build_payload(messages: list[dict[str, str]], stream: bool, prompt: str = SYSTEM_PROMPT) -> dict:
    return {
        "model": OLLAMA_MODEL,
        "messages": [{"role": "system", "content": prompt}, *messages],
        "stream": stream,
        "options": {"num_ctx": CONTEXT_TOKENS, "num_predict": REPLY_TOKENS},
    }


def check_status(response: httpx.Response):
    if response.status_code == 404:
        raise AIError(f"The AI model '{OLLAMA_MODEL}' is not installed. Run: ollama pull {OLLAMA_MODEL}", 503)
    if response.is_error:
        raise AIError("The AI model returned an error. Please try again.", 502)


def cut_off(data: dict) -> bool:
    # Only "length" means the reply hit num_predict; "stop", a missing reason or anything else counts as complete.
    return data.get("done_reason") == "length"


def parse_model_reply(payload: str | bytes) -> tuple[dict, str]:
    try:
        data = json.loads(payload)
        if not isinstance(data, dict) or ("done" in data and type(data["done"]) is not bool):
            raise ValueError
        if "error" in data:
            raise AIError("The AI model returned an error. Please try again.", 502)
        message = data.get("message", {})
        if not isinstance(message, dict) or not isinstance(text := message.get("content", ""), str):
            raise ValueError
        return data, text
    except ValueError:
        raise AIError("The connection to the AI model was lost. Please try again.", 502) from None


async def generate_reply(messages: list[dict[str, str]], prompt: str = SYSTEM_PROMPT) -> tuple[str, bool]:
    """Returns the reply and whether it was cut off at the length limit."""
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            response = await client.post(f"{OLLAMA_URL}/api/chat", json=build_payload(messages, stream=False, prompt=prompt))
    except httpx.ConnectError:
        raise AIError("The AI model is not available. Please check that Ollama is running.", 503)
    except httpx.TimeoutException:
        raise AIError("The AI model took too long to respond. Please try again.", 504)
    except httpx.HTTPError:
        raise AIError("The connection to the AI model was lost. Please try again.", 502)

    check_status(response)
    data, reply = parse_model_reply(response.content)
    reply = reply.strip()
    if not reply:
        raise AIError("The AI model returned an empty reply. Please try again.", 502)
    return reply, cut_off(data)


# Yields {"text": ...} pieces and then {"done": True, "truncated": ...}, as they go into the NDJSON stream.
# A reply without any text (also a "load" or "unload" response) is an error.
# Closing the generator closes the connection, which makes Ollama stop generating.
async def stream_reply(messages: list[dict[str, str]], prompt: str = SYSTEM_PROMPT) -> AsyncGenerator[dict, None]:
    replied = False
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            async with client.stream(
                "POST", f"{OLLAMA_URL}/api/chat", json=build_payload(messages, stream=True, prompt=prompt)
            ) as response:
                check_status(response)
                async for line in response.aiter_lines():
                    if not line:
                        continue
                    data, text = parse_model_reply(line)
                    if text:
                        replied = True
                        yield {"text": text}
                    if data.get("done"):
                        if not replied:
                            raise AIError("The AI model returned an empty reply. Please try again.", 502)
                        yield {"done": True, "truncated": cut_off(data)}
                        return
    except httpx.ConnectError:
        raise AIError("The AI model is not available. Please check that Ollama is running.", 503)
    # The read timeout applies to each piece, so only a model that stops responding times out.
    except httpx.TimeoutException:
        raise AIError("The AI model took too long to respond. Please try again.", 504)
    except httpx.HTTPError:
        raise AIError("The connection to the AI model was lost. Please try again.", 502)
    # Ollama closed the stream without saying it was done.
    raise AIError("The connection to the AI model was lost. Please try again.", 502)
