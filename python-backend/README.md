# TabDesk Python Backend (FastAPI + google-genai)

Drop-in Python replacement for `server.ts`'s `POST /api/tabdesk/ai-plan` streaming endpoint.

## Run locally

```bash
cd python-backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export GEMINI_API_KEY="your-gemini-api-key"
uvicorn server:app --host 0.0.0.0 --port 8000 --reload
```

Verify health:

```bash
curl http://localhost:8000/api/health
```

## Connect the Chrome extension

In your extracted `tabdesk-chrome-extension-mv3/popup.js`, change `DEFAULT_API_BASE` to:

```js
const DEFAULT_API_BASE = "http://localhost:8000";
```

And in `manifest.json`, ensure `"host_permissions"` includes:

```json
"http://localhost:8000/*"
```

Then click Reload in `chrome://extensions`.
