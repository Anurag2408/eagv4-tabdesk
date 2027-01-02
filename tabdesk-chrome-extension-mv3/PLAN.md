# TabDesk Session 2: implementation plan

Status: built. **Changed since this plan was approved:** the Gemini call, validation, retry and eval
are in a local Python server (`server/`), not in the extension. Decisions 1, 2 and 4 and the
file list below describe the earlier design. See [README.md](README.md) for the current one.

## Where the extension stands

| # | Assignment step | Today | Work left |
|---|---|---|---|
| 1 | Session 1 extension | Works from local code: groups, cleaner, inbox | None |
| 2 | Connect to Gemini Flash or Claude Haiku | Calls a private AI Studio preview server, which redirects to a cookie check without a login | Call Gemini directly |
| 3 | Streaming | UI is there; depends on that server | Read Gemini's stream directly |
| 4 | Schema, validation, one retry with the error | UI is there; the logic is on the server and not in this folder | Write it in the extension |
| 5 | Two-model baseline | 5 tasks and a runner exist; the server decides "success" | Score in the extension, save a table |
| 6 | Video and repository | Not done | Script, README, results file |
| 7 | LinkedIn or X (optional) | Not done | Draft post |

## Decisions

1. **Call Gemini directly from the extension; drop the server.** A reviewer can then load the
   extension with their own key, and all the graded logic is visible in the repository.
2. **The API key is typed into a settings field** and kept in `chrome.storage.local`, on this
   machine and unencrypted. It never goes in the code or the repository. Use a key made only for this project.
3. **Keep the two models already chosen**: `gemini-3.5-flash-lite` and `gemini-4-hydrogen`.
   Both are in Google's current model list, and one key covers both.
4. **No libraries or build step.** A small hand-written validator is enough for one schema.

## Changes by file

### New: `lib/schema.js`
- The JSON Schema sent to Gemini: `summary`, `groups[] {name, color, tabIds}`,
  `closeCandidateIds`, `suspendCandidateIds`, `readTomorrowIds`.
- `validatePlan(text, tabs)` returns the plan or a list of precise errors. It checks:
  - the text parses as JSON, required fields exist, types and colors are right, no extra fields
  - every tab ID was in the request (catches invented IDs)
  - no tab is in two groups, or marked both close and suspend, or both close and read

### New: `lib/gemini.js`
- `streamGemini({key, model, contents, schema, onDelta, signal})` posts to
  `/v1beta/models/{model}:streamGenerateContent?alt=sse`, with the key in a header.
- Handles events split across network chunks, `\r\n` line endings and a last event with no blank line.
- Returns text, time to first token, total latency and token counts, including thinking tokens.
- Clear errors for a bad key, rate limit, blocked reply and cut-off reply.

### New: `lib/triage.js`
- `runTriage()`: stream, validate, and on failure retry **once**, sending the previous reply and
  the exact validation errors. If the second reply fails too, show the errors and offer no plan to apply.
- Rate-limit waits are separate and never count as the validation retry.
- "Test retry loop" breaks the first reply on purpose, for the video. The eval never uses it.

### New: `lib/eval.js`
- Move the 5 tasks here and give each fixed pass rules:

| Task | Passes when the final plan is valid and |
|---|---|
| Research & Maps Sprint | closes `t2` only; reads are `t1` and `t5` |
| Bug-Fix Tab Cleanup | closes `b3` only; suspends `b5`; `b1`, `b2`, `b4` share a group |
| Selective Day-End Inbox | reads are `e1` and `e2`; suspends `e4`; `e3` is left open |
| RAM & Stale Tab Audit | closes `r2` only; suspends `r3` and `r5`; `r1`, `r4` are left open |
| Mixed Work & Reading Reset | `m1`, `m3` are not grouped with `m2` or `m5`; 1–2 reads |

- The prompt states the rules these depend on: keep the most recently active copy of a
  duplicate, and "stale" means idle for 24 hours or more.
- 5 tasks x 2 models x 3 repeats = 30 runs, and at most 60 requests with validation retries.
- Failed runs stay in the table. Today they are recorded with zero latency and zero cost.

### Changed
- `popup.js`: use the new modules; add key settings and a Stop button; export results as Markdown and JSON.
- `popup.js`, Apply Plan: list the tabs to be closed and ask first; never close the active tab.
  Today one click closes every tab the model names, including the active one.
- `popup.html`, `sidepanel.html`: load `popup.js` as a module; correct the footer.
- `manifest.json`: replace both current hosts with `https://generativelanguage.googleapis.com/*`; version 2.1.0.
- `README.md` (replaces `README.txt`): setup, how validation and retry work, results, video link, privacy.
- `.gitignore`: `.idea/`, `.DS_Store`, `*.zip`.

## Results table (`RESULTS.md`)

| Model | Runs | Success | Valid JSON, first try | Valid JSON, after retry | Median latency | Median first token | Cost per run | Total cost |
|---|---|---|---|---|---|---|---|---|

Below it: per-task results, run date, prices used, and 2–3 sentences on which model to choose.
Cost is tokens x the paid price, even if the free tier is used, and includes retries:

| Model | Input / 1M | Output / 1M, thinking included |
|---|---|---|
| `gemini-3.5-flash-lite` | $0.30 | $2.50 |
| `gemini-4-hydrogen` | $1.50 | $7.50 |

Recheck both on Google's pricing page on the day of the run.

## Order of work

1. Schema and validator, with Node tests for good, malformed and invented-ID replies.
2. Gemini streaming, tested against saved chunks, including awkward splits.
3. Retry loop, tested with a fake model: valid first time, fixed on retry, fails twice.
4. Connect the UI, then one live call per model. This confirms the schema field
   (`responseJsonSchema`), whose documentation was ambiguous.
5. Eval scoring, tested with hand-written plans; then the 30 live runs.
6. `RESULTS.md`, README and video script.

## What you do

- Create a Gemini API key and paste it into the extension yourself.
- Load the unpacked folder in Chrome and click Run Eval. **Use the side panel**: the popup closes
  when it loses focus, which would end the run.
- Record and upload the video, then submit the link on the LMS.

**Privacy:** AI Triage sends open tab titles and URLs to Google. Use a separate Chrome profile
with harmless tabs, not work tabs. The code will also strip query strings and fragments from the URLs it sends,
marking duplicates locally first so that information is not lost.

## Video outline (2–3 minutes)

1. Open the side panel with about 8 tabs, including a duplicate. (15 s)
2. Run AI Triage and show the text arriving live. (30 s)
3. Turn on "Test retry loop": first reply fails, the error is shown, the retry passes. (35 s)
4. Apply the plan: confirmation, then groups appear. (20 s)
5. Show the eval and `RESULTS.md`, and say which model you would choose. (40 s)

Keep the API key off screen.

## Done when

- A fresh Chrome profile with only a key can stream a plan and apply it.
- Every reply is validated, and a failure causes exactly one retry containing the error.
- All Node tests pass, and `RESULTS.md` has 15 real runs per model.
- The repository contains no key and no `.idea` files.
