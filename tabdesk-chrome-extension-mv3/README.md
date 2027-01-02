# TabDesk: Tab & Workspace Manager

A Chrome extension (Manifest V3) that groups tabs, removes duplicates, suspends stale tabs and
keeps a reading inbox. **AI Triage** streams a plan for your open tabs from Gemini, validates it
against a schema, and applies it once you approve.

The extension is only the user interface. A small local Python server calls Gemini, validates
replies, retries, and runs the eval.

## Setup

You need Chrome, Python 3.10 or later, and a [Gemini API key](https://aistudio.google.com/apikey).

1. Install the Python packages, from this folder:

   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   ```

2. Set the key. This prompts for it, so it stays out of your shell history (zsh):

   ```bash
   read -rs "GEMINI_API_KEY?Gemini API key: " && export GEMINI_API_KEY
   ```

3. Start the server, and leave it running:

   ```bash
   python -m server
   ```

4. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and select this folder.
5. Open TabDesk, click **Side Panel**, then **AI Triage**.

## How AI Triage works

```
side panel --tabs--> Python server --prompt + schema--> Gemini
side panel <--events as they arrive-- Python server <--stream-- Gemini
```

1. **Stream** (`server/gemini.py`): text is forwarded to the panel as it arrives.
2. **Validate** (`server/schema.py`): every reply must match a strict Pydantic model. It must also
   use only real tab IDs, with no tab in two groups, or marked for closing and also for suspending or reading.
3. **Retry once** (`server/triage.py`): if validation fails, the model gets its previous reply and
   the exact errors. If the second reply fails too, there is no plan to apply.
4. **Apply** (`popup.js`): you review the plan and choose which duplicates to close. The active tab
   and pinned tabs are never closed.

Waiting out a rate limit is separate from the validation retry. **Test retry loop** cuts the
first reply short on purpose, to show the retry working. The eval never uses it.

## Results

See [RESULTS.md](RESULTS.md), which the eval creates: 5 tasks, 2 models and 3 repeats, 30 runs in total.

```bash
python -m server.evaluate
```

It saves after every run. If it stops, for example at a quota limit, run it again to resume.
`--fresh` discards earlier runs. The panel also shows the results.

## Tests

```bash
python -m pytest
```

## Privacy

- AI Triage sends the titles and addresses of up to 30 open tabs to Google when you click the
  button. Query strings and fragments are removed first. Everything else stays on your machine.
- The API key is only in the server's environment. It is never in the extension or this repository.
- The server listens on `127.0.0.1` and refuses requests from websites.

## Demo video

Link: to be added.
