import asyncio
import copy
import json

import httpx
import pytest
from fastapi.testclient import TestClient

from server import app as app_module
from server import evaluate
from server.evaluate import TASKS, TOTAL_RUNS, failed_checks, results_markdown, run_eval, summarize
from server.gemini import GeminiError, Reply, cost_usd, stream_gemini
from server.schema import gemini_schema, validate_plan
from server.tabs import Tab, prepare_tabs
from server.triage import run_triage

MODEL = "gemini-3.5-flash-lite"
GOOD = {
    "summary": "ok", "groups": [{"name": "Work", "color": "blue", "tabIds": ["1"]}],
    "closeCandidateIds": ["2"], "suspendCandidateIds": [], "readTomorrowIds": ["1"],
}
TABS = [
    Tab(id="1", title="A", url="https://a.com/x?token=secret#top", lastActiveHoursAgo=1),
    Tab(id="2", title="A", url="https://a.com/x?token=secret&utm_source=q", lastActiveHoursAgo=9),
]


def sse(event):
    return f"data: {json.dumps(event)}\r\n\r\n"


def reply(text, finish="STOP"):
    part = lambda t: {"content": {"parts": [{"text": t}]}}
    usage = {"usageMetadata": {"promptTokenCount": 100, "candidatesTokenCount": 20, "thoughtsTokenCount": 30}}
    # The last event has no trailing blank line.
    return sse({"candidates": [part(text[:5])]}) + sse({"candidates": [part(text[5:]) | {"finishReason": finish}]}) + sse(usage).rstrip()


class Chunks(httpx.AsyncByteStream):
    def __init__(self, data, size):
        self.data, self.size = data, size

    async def __aiter__(self):
        for i in range(0, len(self.data), self.size):
            yield self.data[i:i + self.size]


def fake_client(*responses, size=7):
    """An HTTP client that returns the given (body, status) pairs in order and records requests."""
    calls, queue = [], list(responses)

    def handler(request):
        calls.append(request)
        body, status = queue.pop(0)
        return httpx.Response(status, stream=Chunks(body.encode(), size))

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    client.calls = calls
    return client


def collect(agen):
    async def run():
        return [x async for x in agen]
    return asyncio.run(run())


def stream(body, status=200, size=7):
    return collect(stream_gemini(fake_client((body, status), size=size), "k", MODEL, "s", [], {}))


def triage(client, **kw):
    return collect(run_triage(client, "k", MODEL, TABS, **kw))


# Validation

def test_accepts_good_plan():
    plan, errors = validate_plan(json.dumps(GOOD), ["1", "2"])
    assert errors == [] and plan.model_dump() == GOOD


@pytest.mark.parametrize("change, message", [
    (lambda p: p.pop("summary"), "summary: Field required"),
    (lambda p: p.update(extra=1), "extra: Extra inputs"),
    (lambda p: p.update(summary=" "), "must not be empty"),
    (lambda p: p.update(groups={}), "groups: Input should be a valid array"),
    (lambda p: p.update(groups=[None]), "groups.0"),
    (lambda p: p["groups"][0].update(color="red"), "groups.0.color"),
    (lambda p: p["groups"][0].update(tabIds=[]), "must not be empty"),
    (lambda p: p.update(closeCandidateIds=[2]), "closeCandidateIds.0: Input should be a valid string"),
    (lambda p: p.update(closeCandidateIds=["99"]), '"99" is not in the input'),
    (lambda p: p.update(closeCandidateIds=["2", "2"]), "more than once"),
    (lambda p: p["groups"].append(p["groups"][0]), "already in groups.0"),
    (lambda p: p.update(suspendCandidateIds=["2"]), "both closeCandidateIds and suspendCandidateIds"),
    (lambda p: p.update(readTomorrowIds=["2"]), "both closeCandidateIds and readTomorrowIds"),
])
def test_rejects_bad_plan(change, message):
    bad = copy.deepcopy(GOOD)
    change(bad)
    plan, errors = validate_plan(json.dumps(bad), ["1", "2"])
    assert plan is None and message in "\n".join(errors)


@pytest.mark.parametrize("text", ['{"a":', "", "null", "[]", "```json\n{}\n```"])
def test_rejects_non_objects(text):
    assert validate_plan(text, [])[1]


def test_schema_has_no_refs():
    assert "$" not in json.dumps(gemini_schema())


def test_private_url_parts_are_not_sent_but_duplicates_are_marked():
    out = prepare_tabs(TABS)
    assert "secret" not in json.dumps(out)
    assert [t["duplicateOf"] for t in out] == [None, "1"]


# Streaming

@pytest.mark.parametrize("size", [1, 2, 3, 50, 5000])
def test_stream_survives_any_chunk_size(size):
    thought = sse({"candidates": [{"content": {"parts": [{"text": "hmm", "thought": True}]}}]})
    *deltas, final = stream(thought + reply("héllo 日本 🎉"), size=size)
    assert len(deltas) == 2 and "".join(deltas) == final.text == "héllo 日本 🎉"
    assert (final.input_tokens, final.output_tokens, final.problem) == (100, 50, None)


@pytest.mark.parametrize("body, status, message, retry_after", [
    (sse({"candidates": [{"content": {"parts": [{"text": "half"}]}}]}), 200, "ended before", None),
    (sse({"error": {"code": 503, "message": "busy"}}), 200, "server error", 5),
    ('{"error":{"message":"bad","details":[{"reason":"API_KEY_INVALID"}]}}', 400, "rejected the API key", None),
    ("<html>", 404, "404", None),
    ('{"error":{"details":[{"retryDelay":"7s"}]}}', 429, "rate limit", 7),
    ('{"error":{"details":[{"quotaId":"RequestsPerDay"},{"retryDelay":"7s"}]}}', 429, "daily limit", None),
])
def test_api_failures(body, status, message, retry_after):
    with pytest.raises(GeminiError, match=message) as exc:
        stream(body, status)
    assert exc.value.retry_after == retry_after


def test_blocked_prompt_is_a_bad_reply():
    [final] = stream(sse({"promptFeedback": {"blockReason": "SAFETY"}}))
    assert isinstance(final, Reply) and "SAFETY" in final.problem


# Retry

def test_valid_first_reply_is_not_retried():
    client = fake_client((reply(json.dumps(GOOD)), 200))
    result = triage(client)[-1]
    assert (result["attempts"], result["firstValid"], result["finalValid"], len(client.calls)) == (1, True, True, 1)
    assert result["costUsd"] == cost_usd(MODEL, 100, 50)
    assert client.calls[0].headers["x-goog-api-key"] == "k" and "secret" not in client.calls[0].content.decode()


def test_retry_includes_previous_reply_and_exact_error():
    bad = json.dumps(GOOD | {"closeCandidateIds": ["99"]})
    client = fake_client((reply(bad), 200), (reply(json.dumps(GOOD)), 200))
    result = triage(client)[-1]
    assert (result["attempts"], result["firstValid"], result["finalValid"]) == (2, False, True)
    assert (result["inputTokens"], result["outputTokens"]) == (200, 100)
    _, previous, fix = json.loads(client.calls[1].content)["contents"]
    assert previous["parts"][0]["text"] == bad
    assert result["errors"][0]["errors"][0] in fix["parts"][0]["text"]


def test_only_one_retry():
    client = fake_client((reply("nope!!"), 200), (reply("{}{}{}"), 200))
    result = triage(client)[-1]
    assert (result["attempts"], result["finalValid"], result["plan"], len(client.calls)) == (2, False, None, 2)


def test_cut_off_reply_is_invalid_even_if_it_parses():
    client = fake_client((reply(json.dumps(GOOD), "MAX_TOKENS"), 200), (reply(json.dumps(GOOD)), 200))
    assert "cut off" in triage(client)[-1]["errors"][0]["errors"][0]


def test_demo_switch_damages_only_the_first_reply():
    client = fake_client(*[(reply(json.dumps(GOOD)), 200)] * 2)
    result = triage(client, break_first=True)[-1]
    assert (result["attempts"], result["finalValid"]) == (2, True)


def test_rate_limit_wait_is_not_a_validation_retry():
    waits = []

    async def sleep(s):
        waits.append(s)
    client = fake_client(('{"error":{"details":[{"retryDelay":"3s"}]}}', 429), (reply(json.dumps(GOOD)), 200))
    result = triage(client, sleep=sleep)[-1]
    assert (result["attempts"], result["firstValid"], waits) == (1, True, [3])


# Eval

def make_plan(groups, close, suspend, read):
    return {
        "summary": "s", "groups": [{"name": "g", "color": "blue", "tabIds": g.split()} for g in groups],
        "closeCandidateIds": close.split(), "suspendCandidateIds": suspend.split(), "readTomorrowIds": read.split(),
    }


PERFECT = {
    "task-research-sprint": make_plan(["t1 t5", "t3 t4"], "t2", "t4", "t5 t1"),
    "task-bugfix-cleanup": make_plan(["b1 b2 b4", "b5"], "b3", "b5", ""),
    "task-eod-inbox": make_plan(["e1 e2", "e3 e4"], "", "e4", "e1 e2"),
    "task-ram-audit": make_plan(["r1 r3 r4 r5"], "r2", "r3 r5", ""),
    "task-mixed-reset": make_plan(["m1 m3 m4", "m2", "m5"], "", "m2 m5", "m2"),
}


@pytest.mark.parametrize("task", TASKS, ids=lambda t: t["id"])
def test_scoring_agrees_with_the_prompt_rules(task):
    best = PERFECT[task["id"]]
    tabs = prepare_tabs([Tab(**t) for t in task["tabs"]])
    assert validate_plan(json.dumps(best), [t["id"] for t in tabs])[1] == []
    assert failed_checks(task["id"], best) == []
    assert failed_checks(task["id"], make_plan([], "", "", ""))
    assert failed_checks(task["id"], None) == ["no valid plan"]
    assert [t["id"] for t in tabs if t["duplicateOf"]] == best["closeCandidateIds"]
    assert [t["id"] for t in tabs if t["idleHours"] >= 24 and not t["duplicateOf"]] == best["suspendCandidateIds"]


def test_eval_resumes_after_an_api_failure():
    calls = 0

    def fake(fail_at):
        async def run(client, key, model, tabs, goal):
            nonlocal calls
            calls += 1
            if calls == fail_at:
                raise GeminiError("quota")
            task = next(t for t in TASKS if t["goal"] == goal)
            yield {"type": "result", "model": model, "plan": PERFECT[task["id"]], "attempts": 1, "firstValid": True,
                   "finalValid": True, "errors": [], "latencyMs": 1000, "ttftMs": 200, "costUsd": 0.001}
        return run

    runs = []
    evaluate_args = {"save": lambda r: None, "log": lambda m: None}
    with pytest.raises(GeminiError):
        asyncio.run(run_eval(None, "k", runs, triage=fake(4), **evaluate_args))
    assert len(runs) == 3 and "Incomplete" in results_markdown(runs)
    asyncio.run(run_eval(None, "k", runs, triage=fake(None), **evaluate_args))
    assert len(runs) == TOTAL_RUNS == len({(r["repeat"], r["taskId"], r["model"]) for r in runs})
    assert [(s["runs"], s["success"]) for s in summarize(runs)] == [(15, 15), (15, 15)]
    assert "| 100% (15/15) | 100% (15/15) | 100% (15/15) | 1.00 s | 0.20 s |" in results_markdown(runs)


# HTTP server

BODY = {"model": MODEL, "tabs": [t.model_dump() for t in TABS]}


@pytest.fixture
def api(monkeypatch, tmp_path):
    monkeypatch.setenv("GEMINI_API_KEY", "k")
    monkeypatch.setattr(evaluate, "RUNS_FILE", tmp_path / "runs.json")
    with TestClient(app_module.app, base_url="http://127.0.0.1:8765") as client:
        yield client


def test_triage_endpoint_streams_events(api):
    app_module.app.state.client = fake_client((reply(json.dumps(GOOD)), 200))
    res = api.post("/triage", json=BODY, headers={"origin": "chrome-extension://abc"})
    assert [json.loads(line)["type"] for line in res.text.splitlines()] == ["attempt", "delta", "delta", "result"]


def test_api_failure_becomes_an_error_event(api):
    app_module.app.state.client = fake_client(("{}", 403))
    assert json.loads(api.post("/triage", json=BODY).text.splitlines()[-1])["type"] == "error"


def test_websites_are_refused(api):
    assert api.post("/triage", json=BODY, headers={"origin": "https://evil.com"}).status_code == 403
    assert api.get("/status", headers={"host": "evil.com"}).status_code == 400


def test_bad_requests(api, monkeypatch):
    assert api.post("/triage", json=BODY | {"model": "x"}).status_code == 422
    assert api.post("/triage", json=BODY | {"tabs": []}).status_code == 422
    monkeypatch.delenv("GEMINI_API_KEY")
    assert api.post("/triage", json=BODY).status_code == 503
    assert api.get("/status").json()["hasKey"] is False
