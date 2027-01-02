"""Local server for the extension. Start with: python -m server"""

import json
import os
from contextlib import asynccontextmanager
from typing import Annotated

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field, field_validator
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .evaluate import TOTAL_RUNS, load_runs, summarize
from .gemini import MODELS, GeminiError
from .tabs import Tab
from .triage import run_triage


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with httpx.AsyncClient(timeout=httpx.Timeout(120, connect=10)) as client:
        app.state.client = client
        yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def extension_only(request: Request, call_next):
    """Stop websites open in the browser from using this server, and so the API key."""
    origin = request.headers.get("origin")
    if origin and not origin.startswith("chrome-extension://"):
        return JSONResponse({"detail": "Only the TabDesk extension may call this server."}, 403)
    return await call_next(request)


# With the check above, this also blocks DNS rebinding.
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])


def api_key() -> str:
    return os.environ.get("GEMINI_API_KEY", "").strip()


class TriageRequest(BaseModel):
    model: str
    tabs: Annotated[list[Tab], Field(min_length=1, max_length=30)]
    breakFirst: bool = False

    @field_validator("model")
    @classmethod
    def known_model(cls, v):
        if v not in MODELS:
            raise ValueError("unknown model")
        return v


@app.get("/status")
def status():
    runs = load_runs()
    return {
        "hasKey": bool(api_key()),
        "models": [{"id": m.id, "label": m.label} for m in MODELS.values()],
        "eval": {"runs": len(runs), "total": TOTAL_RUNS, "summary": summarize(runs)},
    }


@app.post("/triage")
async def triage(body: TriageRequest, request: Request):
    """Stream newline-delimited JSON events."""
    key = api_key()
    if not key:
        raise HTTPException(503, "GEMINI_API_KEY is not set. Set it and restart the server.")

    async def events():
        try:
            async for event in run_triage(request.app.state.client, key, body.model, body.tabs, break_first=body.breakFirst):
                yield json.dumps(event) + "\n"
        except GeminiError as exc:
            yield json.dumps({"type": "error", "message": str(exc)}) + "\n"

    return StreamingResponse(events(), media_type="application/x-ndjson")
