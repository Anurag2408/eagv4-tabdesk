TabDesk — Tab & Workspace Manager (Chrome Extension MV3)
========================================================

Privacy: 100% local. Zero accounts, zero cloud sync, zero host permissions.

Features:
1. Auto Tab Grouper: Clusters open tabs into collapsible Chrome tab groups by project/domain.
   Save and restore full workspace sessions with one click.
2. Duplicate & Stale Tab Cleaner: Detects normalized duplicate URLs (ignoring utm_* params)
   and tabs idle 24+ hours with estimated memory footprint. Safely closes duplicates or uses
   native chrome.tabs.discard() to suspend stale tabs without losing URLs.
3. Daily Tab Inbox ("Read Tomorrow"): Sweeps open tabs into a persistent checklist so you can
   close Chrome guilt-free, check items off later, or export as Markdown.

How to install:
1. Unzip this folder.
2. Open chrome://extensions and turn on Developer mode.
3. Click "Load unpacked" and select the extracted folder.
4. Pin TabDesk to your Chrome toolbar.

---

## Web App & Backends (TabDesk + GeoDigest)

This repository also includes the React/Vite web app, Node/Express backend (`server.ts`), and Python backend (`python-backend/`).

**Prerequisites:** Node.js

1. Install dependencies:
   `npm install`
2. Set `GEMINI_API_KEY` in `.env.local` (see `.env.example`)
3. Run the app:
   `npm run dev`

See [python-backend/README.md](python-backend/README.md) for the Python backend and [RESULTS.md](RESULTS.md) for benchmark results.
