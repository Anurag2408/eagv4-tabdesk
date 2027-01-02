# TabDesk AI Benchmark Results

Run date: 2026-12-28 · Baseline suite: 5 tab-management tasks · Schema-validated JSON with 1 automatic error-guided retry.

## Summary Comparison

| Model | Tasks | Success Rate | 1st-Try Valid JSON | Final Valid JSON | Avg TTFT | Avg Latency | Retries | Est. Total Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Gemini Flash Lite (gemini-3.5-flash-lite) | 5 | 80% | 80% | 80% | 6150 ms | 6745 ms | 1 | $0.00060 |
| Gemini 4 Hydrogen (gemini-4-hydrogen) | 5 | 20% | 20% | 20% | 38202 ms | 38883 ms | 0 | $0.00064 |

## Per-Task Breakdown

| Model | Task | Attempts | 1st-Try JSON | Final Valid | TTFT | Latency | Est. Cost |
| --- | --- | ---: | :---: | :---: | ---: | ---: | ---: |
| gemini-3.5-flash-lite | Research & Maps Sprint | 2 | No | No | 18943 ms | 20016 ms | $0.00010 |
| gemini-3.5-flash-lite | Bug-Fix Tab Cleanup | 1 | Yes | Yes | 912 ms | 1333 ms | $0.00012 |
| gemini-3.5-flash-lite | Selective Day-End Inbox | 1 | Yes | Yes | 9575 ms | 10004 ms | $0.00011 |
| gemini-3.5-flash-lite | RAM & Stale Tab Audit | 1 | Yes | Yes | 538 ms | 1158 ms | $0.00014 |
| gemini-3.5-flash-lite | Mixed Work & Reading Reset | 1 | Yes | Yes | 782 ms | 1216 ms | $0.00013 |
| gemini-4-hydrogen | Research & Maps Sprint | 1 | No | No | - ms | 0 ms | $0.00000 |
| gemini-4-hydrogen | Bug-Fix Tab Cleanup | 1 | No | No | - ms | 0 ms | $0.00000 |
| gemini-4-hydrogen | Selective Day-End Inbox | 1 | Yes | Yes | 38202 ms | 38883 ms | $0.00064 |
| gemini-4-hydrogen | RAM & Stale Tab Audit | 1 | No | No | - ms | 0 ms | $0.00000 |
| gemini-4-hydrogen | Mixed Work & Reading Reset | 1 | No | No | - ms | 0 ms | $0.00000 |

_Cost figures are estimated from token counts using reference per-1M token pricing (`gemini-3.5-flash-lite`: $0.10 in / $0.40 out, `gemini-4-hydrogen`: $0.30 in / $2.50 out)._
