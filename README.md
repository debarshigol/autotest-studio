# AutoTest Studio — Web Application

AI-powered web automation testing framework. Run it in your browser.

## Quick Start (3 commands)

```bash
# 1. Install all dependencies
npm run install:all

# 2. Install Python + Playwright (one time only)
pip install playwright
python -m playwright install chromium

# 3. Start the app
npm start
```

Then open **http://localhost:3000** in your browser.

---

## Project Structure

```
autotest-studio-web/
├── package.json          ← root (run npm start here)
├── server/
│   ├── package.json
│   ├── index.js          ← Express backend (port 4000)
│   └── data/
│       └── scripts/      ← saved .py test scripts go here
└── client/
    ├── package.json
    ├── public/
    │   └── index.html
    └── src/
        ├── App.js
        ├── App.css
        ├── index.js
        ├── components/
        │   ├── Topbar.js
        │   └── Sidebar.js
        └── pages/
            ├── RecordPage.js   ← text/voice/screen input + AI generation
            ├── ScriptsPage.js  ← script library
            ├── RunnerPage.js   ← live test execution
            └── SetupPage.js    ← dependency checker
```

## Prerequisites

| Tool | Version | Download |
|------|---------|----------|
| Node.js | 18+ | https://nodejs.org |
| Python | 3.8+ | https://python.org |
| Anthropic API key | — | https://console.anthropic.com |

## How It Works

1. **Record** — describe test steps in plain English (or use voice / screen recording)
2. **Generate** — Claude AI converts steps into a Playwright Python script
3. **Save** — script is stored on the Express server (`server/data/scripts/`)
4. **Run** — click Run Test; the backend spawns Python, streams live output via SSE
5. **Results** — see per-step Pass/Fail + final verdict in the browser

## API Endpoints (port 4000)

| Method | Path | Description |
|--------|------|-------------|
| GET | /api/health | Server health check |
| GET | /api/scripts | List all saved scripts |
| POST | /api/scripts | Save a new script |
| DELETE | /api/scripts/:name | Delete a script |
| GET | /api/run/:name | Execute script (SSE stream) |
| GET | /api/deps | Check Python/Playwright status |
| GET | /api/install | Install Playwright (SSE stream) |
