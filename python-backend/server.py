"""Standalone Python (FastAPI) backend for the TabDesk Chrome Extension MV3.

Drop-in replacement for server.ts's `POST /api/tabdesk/ai-plan` endpoint:
- Streams Gemini Flash / Hydrogen replies over Server-Sent Events (SSE)
- Enforces strict JSON schema output using google-genai + Pydantic
- Validates every reply (including checking that every tab ID exists)
- Automatically retries ONCE with the exact validation error message on failure
- Tracks TTFT, latency, token usage, and estimated USD cost

Run locally:
    export GEMINI_API_KEY="your-key-here"
    pip install -r requirements.txt
    uvicorn server:app --host 0.0.0.0 --port 8000 --reload
"""

from __future__ import annotations

import asyncio
import json
import math
import os
import re
import time
from typing import Any, AsyncIterator, Literal

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

load_dotenv()

ALLOWED_MODELS = ("gemini-3.5-flash-lite", "gemini-4-hydrogen")
VALID_GROUP_COLORS = ("blue", "slate", "green", "amber", "purple", "cyan")

# Reference USD per 1M tokens (matches src/data/tabdeskAi.ts)
MODEL_PRICING: dict[str, tuple[float, float]] = {
    "gemini-3.5-flash-lite": (0.10, 0.40),
    "gemini-4-hydrogen": (0.30, 2.50),
}

DEFAULT_GOAL = (
    "Group open tabs cleanly by project, flag duplicate URLs to close, "
    "flag 24h+ stale tabs to suspend, and recommend only high-value articles "
    "for Read Tomorrow."
)


class TabdeskPlanGroup(BaseModel):
    name: str = Field(description="Short group label (2-3 words max).")
    color: Literal["blue", "slate", "green", "amber", "purple", "cyan"]
    tabIds: list[str] = Field(description="Exact tab IDs belonging to this group.")
    reason: str = Field(description="Brief explanation for grouping these tabs.")


class TabdeskAiPlan(BaseModel):
    summary: str = Field(
        description="One concise sentence summarizing the workspace cleanup plan."
    )
    groups: list[TabdeskPlanGroup] = Field(
        description="Project-based tab groups covering the open tabs."
    )
    readTomorrowIds: list[str] = Field(
        description="Tab IDs worth saving selectively to Daily Inbox (Read Tomorrow)."
    )
    closeCandidateIds: list[str] = Field(
        description="Duplicate or disposable tab IDs safe to close."
    )
    suspendCandidateIds: list[str] = Field(
        description="Stale non-duplicate tab IDs (idle 24h+) safe to suspend."
    )


def get_gemini_client() -> genai.Client:
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured in environment variables.")
    return genai.Client(api_key=api_key)


def estimate_cost_usd(model_id: str, input_tokens: int, output_tokens: int) -> float:
    in_rate, out_rate = MODEL_PRICING.get(model_id, MODEL_PRICING["gemini-3.5-flash-lite"])
    return (input_tokens / 1_000_000) * in_rate + (output_tokens / 1_000_000) * out_rate


def normalize_tabs(raw_tabs: Any) -> list[dict[str, Any]]:
    if not isinstance(raw_tabs, list):
        return []
    tabs: list[dict[str, Any]] = []
    for idx, item in enumerate(raw_tabs[:40]):
        o = item if isinstance(item, dict) else {}
        tab_id = o.get("id")
        title = o.get("title")
        url = o.get("url")
        domain = o.get("domain")
        hours = o.get("lastActiveHoursAgo")
        mem = o.get("estMemoryMb")
        tabs.append(
            {
                "id": tab_id.strip() if isinstance(tab_id, str) and tab_id.strip() else f"tab-{idx + 1}",
                "title": title[:160] if isinstance(title, str) else "Untitled Tab",
                "url": url[:300] if isinstance(url, str) else "https://example.com",
                "domain": domain[:80] if isinstance(domain, str) else "web",
                "lastActiveHoursAgo": round(float(hours), 1)
                if isinstance(hours, (int, float)) and math.isfinite(hours)
                else 1.0,
                "estMemoryMb": round(float(mem))
                if isinstance(mem, (int, float)) and math.isfinite(mem)
                else 120,
                "suspended": bool(o.get("suspended", False)),
            }
        )
    return tabs


def parse_json_from_output(raw: str) -> Any:
    """Parse strict JSON (allowing markdown code fences) without mutating invalid syntax."""
    trimmed = raw.strip()
    fenced = re.search(r"```(?:json)?\s*([\s\S]*?)```", trimmed, flags=re.IGNORECASE)
    candidate = fenced.group(1).strip() if fenced else trimmed
    try:
        return json.loads(candidate)
    except json.JSONDecodeError:
        start_obj = candidate.find("{")
        start_arr = candidate.find("[")
        if start_arr != -1 and (start_obj == -1 or start_arr < start_obj):
            end_arr = candidate.rfind("]")
            if end_arr > start_arr:
                return json.loads(candidate[start_arr : end_arr + 1])
        if start_obj != -1:
            end_obj = candidate.rfind("}")
            if end_obj > start_obj:
                return json.loads(candidate[start_obj : end_obj + 1])
        raise ValueError("Could not parse structured JSON returned by Gemini.")


def validate_tabdesk_plan(
    raw: Any, allowed_tab_ids: set[str] | None = None
) -> tuple[bool, list[str], dict[str, Any] | None]:
    """Mirror src/data/tabdeskAi.ts validateTabdeskPlan() including tab ID integrity."""
    errors: list[str] = []
    if not isinstance(raw, dict):
        return False, ["Root value must be a JSON object."], None

    valid_colors = set(VALID_GROUP_COLORS)

    summary = raw.get("summary")
    if not isinstance(summary, str) or len(summary.strip()) < 5:
        errors.append('Field "summary" must be a non-empty string (at least 5 characters).')

    groups = raw.get("groups")
    if not isinstance(groups, list) or len(groups) == 0:
        errors.append('Field "groups" must be a non-empty array of group objects.')
    else:
        for idx, grp in enumerate(groups):
            if not isinstance(grp, dict):
                errors.append(f"groups[{idx}] must be an object.")
                continue
            name = grp.get("name")
            if not isinstance(name, str) or not name.strip():
                errors.append(f"groups[{idx}].name must be a non-empty string.")
            color = grp.get("color")
            if not isinstance(color, str) or color not in valid_colors:
                errors.append(
                    f"groups[{idx}].color must be one of: {', '.join(VALID_GROUP_COLORS)}."
                )
            reason = grp.get("reason")
            if not isinstance(reason, str) or not reason.strip():
                errors.append(f"groups[{idx}].reason must be a non-empty string.")
            tab_ids = grp.get("tabIds")
            if not isinstance(tab_ids, list) or len(tab_ids) == 0:
                errors.append(f"groups[{idx}].tabIds must be a non-empty array of tab ID strings.")
            else:
                for j, tid in enumerate(tab_ids):
                    if not isinstance(tid, str) or not tid.strip():
                        errors.append(f"groups[{idx}].tabIds[{j}] must be a string.")
                    elif allowed_tab_ids is not None and tid not in allowed_tab_ids:
                        errors.append(
                            f'groups[{idx}].tabIds[{j}] references unknown tab ID "{tid}".'
                        )

    for field in ("readTomorrowIds", "closeCandidateIds", "suspendCandidateIds"):
        val = raw.get(field)
        if not isinstance(val, list):
            errors.append(f'Field "{field}" must be an array of tab ID strings.')
            continue
        for idx, tid in enumerate(val):
            if not isinstance(tid, str) or not tid.strip():
                errors.append(f"{field}[{idx}] must be a string.")
            elif allowed_tab_ids is not None and tid not in allowed_tab_ids:
                errors.append(f'{field}[{idx}] references unknown tab ID "{tid}".')

    if errors:
        return False, errors, None
    return True, [], raw


def sse_event(payload: dict[str, Any]) -> str:
    return f"data: {json.dumps(payload)}\n\n"


app = FastAPI(title="TabDesk AI Python Proxy", version="2.0.0")

# Allow unpacked Chrome extension, localhost, and Cloud Run origins
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"^(chrome-extension://.*|http://localhost(:\d+)?|http://127\.0\.0\.1(:\d+)?|https://.*\.run\.app)$",
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
)


@app.get("/api/health")
async def health() -> dict[str, bool]:
    return {"ok": True}


@app.post("/api/tabdesk/ai-plan")
async def tabdesk_ai_plan(request: Request) -> StreamingResponse:
    body = await request.json()

    raw_model = body.get("model") if isinstance(body, dict) else None
    model = raw_model if isinstance(raw_model, str) and raw_model in ALLOWED_MODELS else "gemini-3.5-flash-lite"

    tabs = normalize_tabs(body.get("tabs") if isinstance(body, dict) else [])
    if not tabs:
        raise HTTPException(status_code=400, detail="At least one open tab is required.")

    raw_goal = body.get("goal") if isinstance(body, dict) else None
    goal = raw_goal.strip()[:300] if isinstance(raw_goal, str) and raw_goal.strip() else DEFAULT_GOAL
    simulate_failure_once = bool(body.get("simulateFailureOnce")) if isinstance(body, dict) else False

    allowed_tab_ids = {t["id"] for t in tabs}
    system_instruction = " ".join(
        [
            "You are TabDesk AI, a precise Chrome tab and workspace organizer.",
            "Return ONLY compact valid JSON conforming strictly to the provided schema—no markdown fences or prose.",
            "Use ONLY exact tab IDs from the provided list; never invent or rename IDs.",
            "Group every tab into a concise 2-3 word project name with one of these colors: blue, slate, green, amber, purple, cyan.",
            "Keep summary to 1 short sentence and each group reason under 6 words.",
            "Select only genuinely useful long-form reads for readTomorrowIds.",
        ]
    )
    base_prompt = f"Goal: {goal}\nOpen tabs ({len(tabs)}):\n{json.dumps(tabs)}"

    async def event_stream() -> AsyncIterator[str]:
        started_at = time.monotonic()
        first_token_ms: int | None = None
        total_input_tokens = 0
        total_output_tokens = 0
        usage_was_estimated = False
        first_try_valid = False
        final_valid = False
        last_raw_output = ""
        last_errors: list[str] = []
        final_plan: dict[str, Any] | None = None
        attempts = 0

        try:
            client = get_gemini_client()

            for attempt in (1, 2):
                attempts = attempt
                yield sse_event({"type": "attempt_start", "attempt": attempt, "model": model})

                attempt_text = ""
                prompt_for_attempt = base_prompt
                if attempt == 2:
                    prompt_for_attempt = "\n".join(
                        [
                            base_prompt,
                            "",
                            "PREVIOUS ATTEMPT FAILED VALIDATION.",
                            f"Error(s): {' | '.join(last_errors)}",
                            f"Previous invalid output: {last_raw_output[:1200]}",
                            "Fix every error and return compact single-line valid JSON matching the schema exactly. Keep reasons under 5 words. No trailing commas.",
                        ]
                    )

                stream_completed = True

                if attempt == 1 and simulate_failure_once:
                    malformed_chunks = [
                        '{"summary": "Ok", ',
                        '"groups": [{"name": "Broken", "color": "neon-pink", "tabIds": []}], ',
                        '"readTomorrowIds": "not-an-array"}',
                    ]
                    for chunk in malformed_chunks:
                        if first_token_ms is None:
                            first_token_ms = int((time.monotonic() - started_at) * 1000)
                        attempt_text += chunk
                        yield sse_event({"type": "delta", "attempt": attempt, "text": chunk})
                        await asyncio.sleep(0.09)
                    total_input_tokens += math.ceil(len(prompt_for_attempt) / 4)
                    total_output_tokens += math.ceil(len(attempt_text) / 4)
                    usage_was_estimated = True
                else:
                    stream_completed = False
                    got_usage = False
                    attempt_in_tokens = 0
                    attempt_out_tokens = 0

                    config = types.GenerateContentConfig(
                        system_instruction=system_instruction,
                        response_mime_type="application/json",
                        response_schema=TabdeskAiPlan,
                    )

                    stream = client.models.generate_content_stream(
                        model=model,
                        contents=prompt_for_attempt,
                        config=config,
                    )

                    for chunk in stream:
                        text = getattr(chunk, "text", None) or ""
                        if text:
                            if first_token_ms is None:
                                first_token_ms = int((time.monotonic() - started_at) * 1000)
                            attempt_text += text
                            yield sse_event({"type": "delta", "attempt": attempt, "text": text})

                        usage = getattr(chunk, "usage_metadata", None)
                        if usage is not None:
                            in_tok = getattr(usage, "prompt_token_count", None)
                            out_tok = getattr(usage, "candidates_token_count", None)
                            if isinstance(in_tok, int):
                                attempt_in_tokens = in_tok
                                got_usage = True
                            if isinstance(out_tok, int):
                                attempt_out_tokens = out_tok
                                got_usage = True

                        candidates = getattr(chunk, "candidates", None) or []
                        if candidates and getattr(candidates[0], "finish_reason", None):
                            stream_completed = True

                    if got_usage:
                        total_input_tokens += attempt_in_tokens
                        total_output_tokens += attempt_out_tokens
                    else:
                        total_input_tokens += math.ceil(
                            (len(system_instruction) + len(prompt_for_attempt)) / 4
                        )
                        total_output_tokens += math.ceil(len(attempt_text) / 4)
                        usage_was_estimated = True

                last_raw_output = attempt_text

                try:
                    parsed = parse_json_from_output(attempt_text)
                except (json.JSONDecodeError, ValueError) as parse_err:
                    msg = str(parse_err) or "Invalid JSON syntax."
                    last_errors = [
                        f"Stream ended early before completion ({msg})"
                        if not stream_completed
                        else f"JSON parse error: {msg}"
                    ]
                    yield sse_event(
                        {
                            "type": "validation_error",
                            "attempt": attempt,
                            "errors": last_errors,
                            "willRetry": attempt == 1,
                        }
                    )
                    if attempt == 1:
                        continue
                    break

                valid, errors, plan = validate_tabdesk_plan(parsed, allowed_tab_ids)
                if valid and plan is not None:
                    if attempt == 1:
                        first_try_valid = True
                    final_valid = True
                    final_plan = plan
                    last_errors = []
                    break

                last_errors = errors
                yield sse_event(
                    {
                        "type": "validation_error",
                        "attempt": attempt,
                        "errors": last_errors,
                        "willRetry": attempt == 1,
                    }
                )

            latency_ms = int((time.monotonic() - started_at) * 1000)
            est_cost_usd = estimate_cost_usd(model, total_input_tokens, total_output_tokens)

            yield sse_event(
                {
                    "type": "complete",
                    "model": model,
                    "success": final_valid and final_plan is not None,
                    "firstTryValid": first_try_valid,
                    "finalValid": final_valid,
                    "attempts": attempts,
                    "latencyMs": latency_ms,
                    "ttftMs": first_token_ms,
                    "inputTokens": total_input_tokens,
                    "outputTokens": total_output_tokens,
                    "usageWasEstimated": usage_was_estimated,
                    "estCostUsd": est_cost_usd,
                    "validationErrors": last_errors,
                    "rawText": last_raw_output,
                    "plan": final_plan,
                }
            )
        except Exception as err:
            yield sse_event({"type": "error", "message": str(err) or "Streaming AI request failed."})

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
