# Baseline results

3 of 30 runs, 2026-12-31: 5 tasks, 2 models, 3 repeats.

**Incomplete: resume the eval before using these numbers.**

| Model | Runs | Success | Valid JSON, first try | Valid JSON, after retry | Median latency | Median first token | Cost per run | Total cost |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| gemini-3.5-flash-lite | 2 | 100% (2/2) | 100% (2/2) | 100% (2/2) | 2.44 s | 2.29 s | $0.00052 | $0.0010 |
| gemini-4-hydrogen | 1 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 55.05 s | 54.65 s | $0.00712 | $0.0071 |

## Success by task

| Task | gemini-3.5-flash-lite | gemini-4-hydrogen |
|---|---:|---:|
| Research & Maps Sprint | 1/1 | 1/1 |
| Bug-Fix Tab Cleanup | 1/1 | 0/0 |
| Selective Day-End Inbox | 0/0 | 0/0 |
| RAM & Stale Tab Audit | 0/0 | 0/0 |
| Mixed Work & Reading Reset | 0/0 | 0/0 |

## How to read this

- **Success**: the final plan is valid and passes every fixed rule for its task (`RULES` in `server/evaluate.py`).
- **Valid JSON**: the reply parses, matches the schema, and uses only real tab IDs without conflicts.
- **Latency** includes the validation retry, but not time spent waiting out rate limits.
- **Cost** is tokens (thinking included) times the paid price checked on 2026-12-31: gemini-3.5-flash-lite $0.30 in, $2.50 out per 1M; gemini-4-hydrogen $1.50 in, $7.50 out per 1M. Free-tier runs are billed at $0.
- The server detects duplicates and passes them to the model as a hint, in the eval as in normal use.
