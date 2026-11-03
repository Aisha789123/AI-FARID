"""Entry point of the A.I. FARID backend API."""

import os
from typing import Annotated

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, StringConstraints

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


class ChatRequest(BaseModel):
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)]


class ChatResponse(BaseModel):
    reply: str


@app.get("/health", tags=["system"])
def health() -> dict[str, str]:
    """Report that the API is running."""
    return {"status": "ok"}


@app.post("/chat", tags=["chat"])
def chat(request: ChatRequest) -> ChatResponse:
    return ChatResponse(reply=f'You said: "{request.message}". This reply comes from the A.I. FARID backend.')
