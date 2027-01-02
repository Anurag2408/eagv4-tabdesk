"""Run the baseline tasks on both models and write RESULTS.md.

    python -m server.evaluate          # run, or resume an interrupted run
    python -m server.evaluate --fresh  # discard earlier runs and start again
"""

import argparse
import asyncio
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path
from statistics import median

import httpx

from .gemini import MODELS, PRICES_CHECKED, GeminiError
from .tabs import Tab
from .triage import run_triage

ROOT = Path(__file__).resolve().parent.parent
RUNS_FILE = ROOT / "results" / "runs.json"
RESULTS_FILE = ROOT / "RESULTS.md"
TASKS = json.loads((Path(__file__).parent / "baseline_tasks.json").read_text("utf-8"))
REPEATS = 3
TOTAL_RUNS = len(TASKS) * len(MODELS) * REPEATS


def _closes(*ids):
    return f"closes exactly {', '.join(ids)}", lambda p: set(p["closeCandidateIds"]) == set(ids)


def _suspends(*ids):
    return f"suspends exactly {', '.join(ids)}", lambda p: set(p["suspendCandidateIds"]) == set(ids)


def _reads(*ids):
    return f"reads exactly {', '.join(ids)}", lambda p: set(p["readTomorrowIds"]) == set(ids)


def _leaves_open(*ids):
    return f"leaves {', '.join(ids)} open", lambda p: not set(ids) & {*p["closeCandidateIds"], *p["suspendCandidateIds"]}


def _group(plan, tab_id):
    return next((i for i, g in enumerate(plan["groups"]) if tab_id in g["tabIds"]), None)


def _together(*ids):
    def check(p):
        found = {_group(p, i) for i in ids}
        return len(found) == 1 and None not in found
    return f"groups {', '.join(ids)} together", check


def _apart(ids, others):
    def check(p):
        found = {_group(p, i) for i in ids}
        return None not in found and not found & {_group(p, i) for i in others}
    return f"groups {', '.join(ids)} apart from {', '.join(others)}", check


RULES = {
    "task-research-sprint": [_closes("t2"), _reads("t1", "t5")],
    "task-bugfix-cleanup": [_closes("b3"), _suspends("b5"), _together("b1", "b2", "b4")],
    "task-eod-inbox": [_reads("e1", "e2"), _suspends("e4"), _leaves_open("e3")],
    "task-ram-audit": [_closes("r2"), _suspends("r3", "r5"), _leaves_open("r1", "r4")],
    "task-mixed-reset": [
        _apart(["m1", "m3"], ["m2", "m5"]),
        ("picks 1 or 2 reads", lambda p: 1 <= len(p["readTomorrowIds"]) <= 2),
    ],
}


def failed_checks(task_id: str, plan: dict | None) -> list[str]:
    """Names of the rules the plan broke. Empty means success."""
    if plan is None:
        return ["no valid plan"]
    return [name for name, ok in RULES[task_id] if not ok(plan)]


def load_runs() -> list[dict]:
    return json.loads(RUNS_FILE.read_text("utf-8")) if RUNS_FILE.exists() else []


async def run_eval(client, key, runs, save, triage=run_triage, log=print) -> list[dict]:
    """Run whatever is missing from `runs`, saving after each one.

    Models alternate, so a slow period affects both. An API failure (key, quota,
    network) stops the eval: it says nothing about the model, so it is not scored.
    """
    done = {(r["repeat"], r["taskId"], r["model"]) for r in runs}
    for repeat in range(1, REPEATS + 1):
        for task in TASKS:
            for model in MODELS:
                if (repeat, task["id"], model) in done:
                    continue
                tabs = [Tab(**t) for t in task["tabs"]]
                async for event in triage(client, key, model, tabs, task["goal"]):
                    if event["type"] == "wait":
                        log(f"  waiting {event['seconds']:.0f}s: {event['message']}")
                failed = failed_checks(task["id"], event["plan"])
                run = {k: v for k, v in event.items() if k != "type"} | {
                    "taskId": task["id"], "task": task["name"], "repeat": repeat,
                    "success": not failed, "failedChecks": failed,
                    "at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                }
                runs.append(run)
                save(runs)
                log(f"{len(runs):>2}/{TOTAL_RUNS} {model:<22} {task['name']:<26} "
                    f"{'pass' if run['success'] else 'FAIL: ' + '; '.join(failed)}  "
                    f"{run['latencyMs']} ms, {run['attempts']} attempt(s)")
    return runs


def summarize(runs: list[dict]) -> list[dict]:
    out = []
    for model in MODELS:
        mine = [r for r in runs if r["model"] == model]
        first = [r["ttftMs"] for r in mine if r["ttftMs"] is not None]
        cost = sum(r["costUsd"] for r in mine)
        out.append({
            "model": model, "runs": len(mine),
            **{k: sum(r[k] for r in mine) for k in ("success", "firstValid", "finalValid")},
            "latencyMs": median(r["latencyMs"] for r in mine) if mine else None,
            "ttftMs": median(first) if first else None,
            "costTotal": cost, "costPerRun": cost / len(mine) if mine else 0,
        })
    return out


def results_markdown(runs: list[dict]) -> str:
    share = lambda n, total: f"{n / total:.0%} ({n}/{total})" if total else "-"  # noqa: E731
    secs = lambda ms: "-" if ms is None else f"{ms / 1000:.2f} s"  # noqa: E731
    dates = sorted({r["at"][:10] for r in runs})
    lines = [
        "# Baseline results", "",
        f"{len(runs)} of {TOTAL_RUNS} runs, {' to '.join(dict.fromkeys([dates[0], dates[-1]]))}: "
        f"{len(TASKS)} tasks, {len(MODELS)} models, {REPEATS} repeats.", "",
    ]
    if len(runs) < TOTAL_RUNS:
        lines += ["**Incomplete: resume the eval before using these numbers.**", ""]
    lines += [
        "| Model | Runs | Success | Valid JSON, first try | Valid JSON, after retry | Median latency | Median first token | Cost per run | Total cost |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for s in summarize(runs):
        n = s["runs"]
        lines.append(
            f"| {s['model']} | {n} | {share(s['success'], n)} | {share(s['firstValid'], n)} | {share(s['finalValid'], n)} "
            f"| {secs(s['latencyMs'])} | {secs(s['ttftMs'])} | ${s['costPerRun']:.5f} | ${s['costTotal']:.4f} |")
    lines += ["", "## Success by task", "", f"| Task | {' | '.join(MODELS)} |", "|---|" + "---:|" * len(MODELS)]
    for t in TASKS:
        cells = []
        for m in MODELS:
            mine = [r for r in runs if r["taskId"] == t["id"] and r["model"] == m]
            cells.append(f"{sum(r['success'] for r in mine)}/{len(mine)}")
        lines.append(f"| {t['name']} | {' | '.join(cells)} |")
    failures = [r for r in runs if not r["success"]]
    if failures:
        lines += ["", "## Failed runs", ""]
        lines += [f"- {r['task']}, {r['model']}, repeat {r['repeat']}: {'; '.join(r['failedChecks'])}" for r in failures]
    prices = "; ".join(f"{m.id} ${m.input_price:.2f} in, ${m.output_price:.2f} out per 1M" for m in MODELS.values())
    lines += [
        "", "## How to read this", "",
        "- **Success**: the final plan is valid and passes every fixed rule for its task (`RULES` in `server/evaluate.py`).",
        "- **Valid JSON**: the reply parses, matches the schema, and uses only real tab IDs without conflicts.",
        "- **Latency** includes the validation retry, but not time spent waiting out rate limits.",
        f"- **Cost** is tokens (thinking included) times the paid price checked on {PRICES_CHECKED}: {prices}. Free-tier runs are billed at $0.",
        "- The server detects duplicates and passes them to the model as a hint, in the eval as in normal use.", "",
    ]
    return "\n".join(lines)


def _save(runs):
    RUNS_FILE.parent.mkdir(exist_ok=True)
    RUNS_FILE.write_text(json.dumps(runs, indent=1, ensure_ascii=False), "utf-8")
    RESULTS_FILE.write_text(results_markdown(runs), "utf-8")


async def _main(fresh: bool) -> int:
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not key:
        print("GEMINI_API_KEY is not set. See README.md.", file=sys.stderr)
        return 1
    runs = [] if fresh else load_runs()
    if len(runs) >= TOTAL_RUNS:
        print("All runs are done. Use --fresh to discard them and start again.")
        return 0
    async with httpx.AsyncClient(timeout=httpx.Timeout(120, connect=10)) as client:
        try:
            await run_eval(client, key, runs, _save)
        except GeminiError as exc:
            print(f"\nStopped: {exc}\n{len(runs)} runs are saved. Run the same command (without --fresh) to resume.", file=sys.stderr)
            return 1
    print(f"\nDone. Wrote {RESULTS_FILE.name}.")
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run the baseline eval.")
    parser.add_argument("--fresh", action="store_true", help="discard earlier runs")
    sys.exit(asyncio.run(_main(parser.parse_args().fresh)))
