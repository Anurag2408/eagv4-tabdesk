# Baseline Model Evaluation

> Task: *Run your baseline task set on two models. Record success, valid-JSON rate, latency and cost in a short table.*

This document records the baseline evaluation of **TabDesk AI Triage** across the 5-task baseline suite on two Gemini models: **`gemini-3.5-flash-lite`** and **`gemini-4-hydrogen`**.

## 1. Complete 5-Task Baseline Suite (`2026-12-28`)

Source: [RESULTS.md](RESULTS.md) · 5 tab-management tasks · Schema-validated JSON with 1 automatic error-guided retry.

| Model | Tasks | Success Rate | 1st-Try Valid JSON | Final Valid JSON | Avg TTFT | Avg Latency | Retries | Est. Total Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Gemini Flash Lite (`gemini-3.5-flash-lite`) | 5 | 80% | 80% | 80% | 6150 ms | 6745 ms | 1 | $0.00060 |
| Gemini 4 Hydrogen (`gemini-4-hydrogen`) | 5 | 20% | 20% | 20% | 38202 ms | 38883 ms | 0 | $0.00064 |

_Cost estimates from the 2026-12-28 run used reference per-1M token pricing: `gemini-3.5-flash-lite` $0.10 in / $0.40 out; `gemini-4-hydrogen` $0.30 in / $2.50 out._

### Per-Task Breakdown (`2026-12-28`)

| Model | Task | Attempts | 1st-Try JSON | Final Valid | TTFT | Latency | Est. Cost |
| --- | --- | ---: | :---: | :---: | ---: | ---: | ---: |
| `gemini-3.5-flash-lite` | Research & Maps Sprint | 2 | No | No | 18943 ms | 20016 ms | $0.00010 |
| `gemini-3.5-flash-lite` | Bug-Fix Tab Cleanup | 1 | Yes | Yes | 912 ms | 1333 ms | $0.00012 |
| `gemini-3.5-flash-lite` | Selective Day-End Inbox | 1 | Yes | Yes | 9575 ms | 10004 ms | $0.00011 |
| `gemini-3.5-flash-lite` | RAM & Stale Tab Audit | 1 | Yes | Yes | 538 ms | 1158 ms | $0.00014 |
| `gemini-3.5-flash-lite` | Mixed Work & Reading Reset | 1 | Yes | Yes | 782 ms | 1216 ms | $0.00013 |
| `gemini-4-hydrogen` | Research & Maps Sprint | 1 | No | No | - ms | 0 ms | $0.00000 |
| `gemini-4-hydrogen` | Bug-Fix Tab Cleanup | 1 | No | No | - ms | 0 ms | $0.00000 |
| `gemini-4-hydrogen` | Selective Day-End Inbox | 1 | Yes | Yes | 38202 ms | 38883 ms | $0.00064 |
| `gemini-4-hydrogen` | RAM & Stale Tab Audit | 1 | No | No | - ms | 0 ms | $0.00000 |
| `gemini-4-hydrogen` | Mixed Work & Reading Reset | 1 | No | No | - ms | 0 ms | $0.00000 |

## 2. Partial Python-Server Eval (`2026-12-31`, Incomplete: 3 of 30 runs)

Source: [tabdesk-chrome-extension-mv3/RESULTS.md](tabdesk-chrome-extension-mv3/RESULTS.md) · Planned: 5 tasks × 2 models × 3 repeats (30 runs total). **Incomplete — resume before treating these numbers as final.**

| Model | Runs | Success | Valid JSON (1st Try) | Valid JSON (After Retry) | Median Latency | Median TTFT | Cost / Run | Total Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `gemini-3.5-flash-lite` | 2 | 100% (2/2) | 100% (2/2) | 100% (2/2) | 2.44 s | 2.29 s | $0.00052 | $0.0010 |
| `gemini-4-hydrogen` | 1 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 55.05 s | 54.65 s | $0.00712 | $0.0071 |

_Pricing checked 2026-12-31 (paid rates, thinking tokens included): `gemini-3.5-flash-lite` $0.30 in / $2.50 out per 1M; `gemini-4-hydrogen` $1.50 in / $7.50 out per 1M._

## Model Selection & Next Step

- **Recommended model for interactive TabDesk AI Triage**: **`gemini-3.5-flash-lite`** — higher success rate and valid-JSON rate in the 5-task suite (80% vs. 20%), dramatically faster streaming latency (~5.8× faster in the 2026-12-28 suite; ~22.6× faster in the partial 2026-12-31 runs), and lower cost per run.
- To resume the full 30-run evaluation on the local Python server:

```bash
cd tabdesk-chrome-extension-mv3
python -m server.evaluate
```

## Demo Video

- Video: [tabdesk-youtube-demo.mp4](tabdesk-youtube-demo.mp4) (1080p, 3:06)
- Captions: [tabdesk-youtube-demo.srt](tabdesk-youtube-demo.srt)
- Script: [tabdesk-chrome-extension-mv3/VIDEO_SCRIPT.md](tabdesk-chrome-extension-mv3/VIDEO_SCRIPT.md)
