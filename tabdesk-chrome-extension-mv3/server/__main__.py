import uvicorn

from .app import api_key, app

if __name__ == "__main__":
    if not api_key():
        print("Warning: GEMINI_API_KEY is not set, so AI Triage will not work. See README.md.")
    uvicorn.run(app, host="127.0.0.1", port=8765)
