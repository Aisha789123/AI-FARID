"""Entry point of the A.I. FARID backend API."""

import json
import os
from collections.abc import AsyncGenerator
from typing import Annotated, Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, StringConstraints, field_validator, model_validator

from app.ai import AIError, SYSTEM_PROMPT, fit_context, generate_reply, stream_reply
from app.calculator_chat import calculator_reply
from app.clock import clock_context
from app.date_chat import date_reply

# Only the most recent messages are sent to the model; older ones are dropped.
MAX_MESSAGES = 20
# Replies can be much longer than questions; the frontend applies the same limits.
MAX_LENGTH = {"user": 4000, "assistant": 16000}

app = FastAPI(
    title="A.I. FARID API",
    description="Backend API for the A.I. FARID assistant platform.",
    version="0.1.0",
)

# Comma-separated list, e.g. "http://localhost:3000,https://aifarid.com".
origins = os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in origins.split(",") if origin.strip()],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=MAX_LENGTH["assistant"])]

    @model_validator(mode="after")
    def check_length(self) -> "Message":
        limit = MAX_LENGTH[self.role]
        if len(self.content) > limit:
            raise ValueError(f"A {self.role} message can be at most {limit} characters.")
        return self


class ChatRequest(BaseModel):
    messages: list[Message] = Field(min_length=1)
    timezone: str | None = Field(default=None, max_length=64)

    @field_validator("messages")
    @classmethod
    def check_messages(cls, messages: list[Message]) -> list[Message]:
        if messages[-1].role != "user":
            raise ValueError("The last message must be from the user.")
        return messages[-MAX_MESSAGES:]


class ChatResponse(BaseModel):
    reply: str
    # True when the reply stopped at the length limit and is incomplete.
    truncated: bool = False


@app.get("/health", tags=["system"])
def health() -> dict[str, str]:
    """Report that the API is running."""
    return {"status": "ok"}


def prepare_chat(request: ChatRequest) -> tuple[list[dict[str, str]], bool, str]:
    prompt = f"{SYSTEM_PROMPT}\n\n{clock_context(request.timezone)}"
    messages, shortened = fit_context([message.model_dump() for message in request.messages], prompt)
    return messages, shortened, prompt


def deterministic_reply(request: ChatRequest) -> str | None:
    message = request.messages[-1].content
    return date_reply(message, request.timezone) or calculator_reply(message)


@app.post("/chat", tags=["chat"])
async def chat(request: ChatRequest) -> ChatResponse:
    local_reply = deterministic_reply(request)
    if local_reply is not None:
        return ChatResponse(reply=local_reply)
    try:
        messages, _, prompt = prepare_chat(request)
        reply, truncated = await generate_reply(messages, prompt)
    except AIError as error:
        raise HTTPException(status_code=error.status_code, detail=error.message)
    return ChatResponse(reply=reply, truncated=truncated)


def ndjson_line(data: dict) -> str:
    return json.dumps(data, ensure_ascii=False) + "\n"


async def local_reply_stream(reply: str, message_count: int) -> AsyncGenerator[str, None]:
    yield ndjson_line({"context_messages": message_count, "context_shortened": False})
    yield ndjson_line({"text": reply})
    yield ndjson_line({"done": True, "truncated": False})


async def ndjson(context: dict, first: dict, pieces: AsyncGenerator[dict, None]) -> AsyncGenerator[str, None]:
    try:
        yield ndjson_line(context)
        yield ndjson_line(first)
        # The last piece is the done line; stream_reply raises if Ollama never sent one.
        async for piece in pieces:
            yield ndjson_line(piece)
    except AIError as error:
        yield ndjson_line({"error": error.message})
    finally:
        # Also runs when the browser disconnects: closes the connection to Ollama.
        await pieces.aclose()


@app.post("/chat/stream", tags=["chat"])
async def chat_stream(request: ChatRequest) -> StreamingResponse:
    """Stream the reply as NDJSON.

    First {"context_messages": n, "context_shortened": bool}: how many of the newest messages the model sees,
    and whether the oldest of those was shortened to fit. Older messages are left out.
    Then {"text": ...} lines, and finally {"done": true, "truncated": bool} or {"error": ...}.
    truncated is true only when the reply stopped at the length limit (num_predict) and is incomplete.
    """
    local_reply = deterministic_reply(request)
    if local_reply is not None:
        return StreamingResponse(local_reply_stream(local_reply, len(request.messages)), media_type="application/x-ndjson")
    # Wait for the first piece, so a missing model, an unreachable Ollama or an empty reply
    # still gives a normal HTTP error. The first piece is always text.
    try:
        messages, shortened, prompt = prepare_chat(request)
        pieces = stream_reply(messages, prompt)
        first = await anext(pieces)
    except AIError as error:
        raise HTTPException(status_code=error.status_code, detail=error.message)
    context = {"context_messages": len(messages), "context_shortened": shortened}
    return StreamingResponse(ndjson(context, first, pieces), media_type="application/x-ndjson")
