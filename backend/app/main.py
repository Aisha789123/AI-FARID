"""Entry point of the A.I. FARID backend API."""

import os
from typing import Annotated, Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, StringConstraints, field_validator

from app.ai import AIError, generate_reply

# Only the most recent messages are sent to the model; older ones are dropped.
MAX_MESSAGES = 20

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
    content: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)]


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
        reply = await generate_reply([message.model_dump() for message in request.messages])
    except AIError as error:
        raise HTTPException(status_code=error.status_code, detail=error.message)
    return ChatResponse(reply=reply)
