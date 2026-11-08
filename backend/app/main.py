"""Entry point of the A.I. FARID backend API."""

import json
import os
from collections.abc import AsyncGenerator
from typing import Annotated, Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, StringConstraints, field_validator, model_validator

from app.ai import AIError, fit_context, generate_reply, stream_reply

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

    @field_validator("messages")
    @classmethod
    def check_messages(cls, messages: list[Message]) -> list[Message]:
        if messages[-1].role != "user":
            raise ValueError("The last message must be from the user.")
        return messages[-MAX_MESSAGES:]


class ChatResponse(BaseModel):
    reply: str


@app.get("/health", tags=["system"])
def health() -> dict[str, str]:
    """Report that the API is running."""
    return {"status": "ok"}


@app.post("/chat", tags=["chat"])
async def chat(request: ChatRequest) -> ChatResponse:
    try:
        messages, _ = fit_context([message.model_dump() for message in request.messages])
        reply = await generate_reply(messages)
    except AIError as error:
        raise HTTPException(status_code=error.status_code, detail=error.message)
    return ChatResponse(reply=reply)


def ndjson_line(data: dict) -> str:
    return json.dumps(data, ensure_ascii=False) + "\n"


async def ndjson(context: dict, first: str, pieces: AsyncGenerator[str, None]) -> AsyncGenerator[str, None]:
    try:
        yield ndjson_line(context)
        yield ndjson_line({"text": first})
        async for text in pieces:
            yield ndjson_line({"text": text})
        yield ndjson_line({"done": True})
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
    Then {"text": ...} lines, and finally {"done": true} or {"error": ...}.
    """
    # Wait for the first piece, so a missing model or an unreachable Ollama still gives a normal HTTP error.
    try:
        messages, shortened = fit_context([message.model_dump() for message in request.messages])
        pieces = stream_reply(messages)
        first = await anext(pieces)
    except StopAsyncIteration:
        raise HTTPException(status_code=502, detail="The AI model returned an empty reply. Please try again.")
    except AIError as error:
        raise HTTPException(status_code=error.status_code, detail=error.message)
    context = {"context_messages": len(messages), "context_shortened": shortened}
    return StreamingResponse(ndjson(context, first, pieces), media_type="application/x-ndjson")
