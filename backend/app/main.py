"""Entry point of the A.I. FARID backend API."""

from fastapi import FastAPI

app = FastAPI(
    title="A.I. FARID API",
    description="Backend API for the A.I. FARID assistant platform.",
    version="0.1.0",
)


@app.get("/health", tags=["system"])
def health() -> dict[str, str]:
    """Report that the API is running."""
    return {"status": "ok"}
