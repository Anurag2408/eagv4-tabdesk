"""Minimal streaming client for the Gemini API."""

import json
import os
import time
from collections.abc import AsyncIterator
from dataclasses import dataclass

import httpx

BASE_URL = os.environ.get("GEMINI_BASE_URL", "https://generativelanguage.googleapis.com")
PRICES_CHECKED = "2026-12-31"


@dataclass(frozen=True)
class Model:
    id: str
    label: str
    input_price: float  # paid USD per 1M tokens
    output_price: float  # includes thinking tokens


MODELS = {
    m.id: m
    for m in (
        Model("gemini-3.5-flash-lite", "Gemini 3.5 Flash-Lite", 0.30, 2.50),
        Model("gemini-4-hydrogen", "Gemini 4 Hydrogen", 1.50, 7.50),
    )
}


def cost_usd(model: str, input_tokens: int, output_tokens: int) -> float:
    m = MODELS[model]
    return (input_tokens * m.input_price + output_tokens * m.output_price) / 1e6


class GeminiError(Exception):
    """An API failure, not a bad reply. retry_after is None when waiting will not help."""

    def __init__(self, message: str, retry_after: float | None = None):
        super().__init__(message)
        self.retry_after = retry_after


@dataclass
class Reply:
    text: str
    problem: str | None  # set when the reply was blocked or cut off
    latency_ms: int
    ttft_ms: int | None
    input_tokens: int
    output_tokens: int


def _api_error(status: int, error: dict) -> GeminiError:
    message = error.get("message") or f"HTTP {status}"
    details = error.get("details") or []
    if status in (401, 403) or any(d.get("reason") == "API_KEY_INVALID" for d in details):
        return GeminiError(f"Gemini rejected the API key: {message}")
    if status == 429:
        if "PerDay" in json.dumps(details):  # a daily limit cannot be waited out
            return GeminiError(f"Gemini daily limit reached: {message}")
        delays = [float(d["retryDelay"].rstrip("s")) for d in details if d.get("retryDelay")]
        return GeminiError(f"Gemini rate limit reached: {message}", delays[0] if delays else 15)
    if status >= 500:
        return GeminiError(f"Gemini server error ({status}): {message}", 5)
    return GeminiError(f"Gemini error ({status}): {message}")


async def _sse_json(res: httpx.Response) -> AsyncIterator[dict]:
    data: list[str] = []
    async for line in res.aiter_lines():
        if line.startswith("data:"):
            data.append(line[5:])
        elif not line and data:
            yield json.loads("\n".join(data))
            data = []
    if data:
        yield json.loads("\n".join(data))


async def stream_gemini(
    client: httpx.AsyncClient, key: str, model: str, system: str, contents: list[dict], schema: dict
) -> AsyncIterator[str | Reply]:
    """Yield text as it arrives, then one Reply."""
    started = time.perf_counter()
    elapsed = lambda: round((time.perf_counter() - started) * 1000)  # noqa: E731
    text, ttft, finish, blocked, usage = "", None, None, None, {}
    body = {
        "systemInstruction": {"parts": [{"text": system}]},
        "contents": contents,
        "generationConfig": {
            "responseMimeType": "application/json",
            "responseJsonSchema": schema,
            "maxOutputTokens": 8192,
        },
    }
    try:
        async with client.stream(
            "POST",
            f"{BASE_URL}/v1beta/models/{model}:streamGenerateContent?alt=sse",
            headers={"x-goog-api-key": key},
            json=body,
        ) as res:
            if res.status_code != 200:
                await res.aread()
                try:
                    error = res.json()["error"]
                except (ValueError, KeyError, TypeError):
                    error = {}
                raise _api_error(res.status_code, error)
            async for event in _sse_json(res):
                if "error" in event:
                    raise _api_error(event["error"].get("code", 500), event["error"])
                usage |= event.get("usageMetadata", {})
                blocked = event.get("promptFeedback", {}).get("blockReason") or blocked
                for cand in event.get("candidates", [])[:1]:
                    finish = cand.get("finishReason") or finish
                    for part in cand.get("content", {}).get("parts", []):
                        if part.get("thought") or not part.get("text"):
                            continue
                        ttft = elapsed() if ttft is None else ttft
                        text += part["text"]
                        yield part["text"]
    except (httpx.HTTPError, json.JSONDecodeError) as exc:
        raise GeminiError(f"Connection to Gemini failed: {exc or type(exc).__name__}") from exc
    if not finish and not blocked:
        raise GeminiError("The Gemini stream ended before the reply was complete.")

    problem = None
    if blocked:
        problem = f"Prompt was blocked: {blocked}"
    elif finish == "MAX_TOKENS":
        problem = "Reply was cut off at the output token limit; be more concise"
    elif finish != "STOP":
        problem = f"Reply was stopped: {finish}"
    yield Reply(
        text, problem, elapsed(), ttft,
        usage.get("promptTokenCount", 0),
        usage.get("candidatesTokenCount", 0) + usage.get("thoughtsTokenCount", 0),
    )
