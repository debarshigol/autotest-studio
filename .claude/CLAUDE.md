# AutoTest Studio — Project Memory for Claude Code
# This file is read automatically by Claude Code on every session.
# Never delete this file. Update it when the project changes.

---

## WHAT THIS PROJECT IS

AutoTest Studio is an AI-powered web automation testing framework.
Users describe test steps in plain English (or voice/screen recording),
Claude AI generates a Playwright Python script, and the app runs it in
a real Chrome browser showing live Pass/Fail results.

---

## TECH STACK

| Layer      | Technology                        | Port  |
|------------|-----------------------------------|-------|
| Frontend   | React 18                          | 3000  |
| Backend    | Node.js + Express                 | 4000  |
| AI Engine  | Anthropic Claude API (browser)    | —     |
| Test Runner| Playwright (Python)               | —     |
| Streaming  | Server-Sent Events (SSE)          | —     |

---

## FOLDER STRUCTURE

```
autotest-web/
├── CLAUDE.md                        ← YOU ARE HERE (project memory)
├── package.json                     ← root: runs both servers via concurrently
├── README.md
├── server/
│   ├── package.json
│   ├── index.js                     ← Express API server (port 4000)
│   └── data/
│       └── scripts/                 ← saved .py test scripts (auto-created)
└── client/
    ├── package.json                 ← has proxy: http://localhost:4000
    ├── public/
    │   └── index.html
    └── src/
        ├── index.js                 ← React 18 entry point
        ├── App.js                   ← routing + global state
        ├── App.css                  ← dark theme CSS variables
        ├── components/
        │   ├── Topbar.js            ← top bar + server status indicator
        │   └── Sidebar.js           ← left nav (Record/Scripts/Run/Setup)
        └── pages/
            ├── RecordPage.js        ← 3 input modes + AI generation
            ├── ScriptsPage.js       ← saved scripts library + viewer
            ├── RunnerPage.js        ← live test execution + SSE streaming
            └── SetupPage.js         ← Python/Playwright dependency checker
```

---

## HOW TO START THE APP

```bash
# First time only
npm install
npm run install:all
pip install playwright
python -m playwright install chromium

# Every time
npm start
```

App opens at http://localhost:3000
Backend runs at http://localhost:4000

---

## CRITICAL RULES — NEVER BREAK THESE

1. Windows uses "python" and "pip" — NOT python3/pip3
   Mac/Linux uses "python3" and "pip3"
   This is handled in server/index.js:
   const PYTHON = process.platform === 'win32' ? 'python' : 'python3';
   const PIP    = process.platform === 'win32' ? 'pip'    : 'pip3';

2. The Anthropic API is called DIRECTLY from the browser (RecordPage.js)
   — it does NOT go through the Express backend
   — the user's API key is stored in localStorage only
   — never move this call to the backend

3. The Anthropic API call MUST include this header:
   'anthropic-dangerous-direct-browser-access': 'true'

4. Always use this model name exactly:
   claude-sonnet-4-20250514

5. client/package.json MUST have:
   "proxy": "http://localhost:4000"
   This is what makes /api/... calls go to the backend

6. Scripts are saved as .py files in server/data/scripts/
   This folder must exist — server creates it automatically on startup

7. Do NOT change port numbers: client=3000, backend=4000

---

## API ROUTES (server/index.js)

| Method | Route               | What it does                          |
|--------|---------------------|---------------------------------------|
| GET    | /api/health         | Health check — returns {ok: true}     |
| GET    | /api/scripts        | List all saved .py scripts            |
| POST   | /api/scripts        | Save script — body: {name, content}   |
| DELETE | /api/scripts/:name  | Delete a script by filename           |
| GET    | /api/run/:name      | Execute script, stream via SSE        |
| GET    | /api/deps           | Check Python + Playwright installed   |
| GET    | /api/install        | Install Playwright, stream via SSE    |

---

## SSE STREAMING FORMAT

The /api/run/:name and /api/install routes use Server-Sent Events.

Script execution stream events:
  data: {"type": "start",  "data": "Running: filename.py"}
  data: {"type": "stdout", "data": "...output line..."}
  data: {"type": "stderr", "data": "...error line..."}
  data: {"type": "exit",   "data": {"code": 0, "success": true}}
  data: {"type": "error",  "data": "error message"}

Install stream events:
  data: {"log": "...pip output line..."}
  data: {"log": "DONE"}
  data: {"log": "ERROR: ...message..."}

---

## GENERATED SCRIPT FORMAT

Every script Claude AI generates must follow this exact format so
RunnerPage.js can parse the output correctly:

```python
from playwright.sync_api import sync_playwright, TimeoutError as PlaywrightTimeoutError

def run_test():
    results = []
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=False)
        page = browser.new_page()

        # Step 1: Description of step
        try:
            # ... playwright action ...
            print("[STEP 1] PASS: Description of step")
            results.append(True)
        except Exception as e:
            print(f"[STEP 1] FAIL: Description of step - {e}")
            results.append(False)

        # ... more steps ...

        browser.close()

    all_passed = all(results)
    print(f"\nTEST RESULT: {'PASS' if all_passed else 'FAIL'}")
    print(f"Steps: {sum(results)}/{len(results)} passed")

if __name__ == "__main__":
    run_test()
```

RunnerPage.js parses these patterns:
  /\[STEP (\d+)\] (PASS|FAIL): (.+)/   ← per step result
  /TEST RESULT: (PASS|FAIL)/            ← final verdict

---

## ANTHROPIC API CALL (RecordPage.js)

```javascript
const response = await fetch('https://api.anthropic.com/v1/messages', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-api-key': apiKey,                                   // from localStorage
    'anthropic-version': '2023-06-01',
    'anthropic-dangerous-direct-browser-access': 'true',   // REQUIRED
  },
  body: JSON.stringify({
    model: 'claude-sonnet-4-20250514',                     // NEVER CHANGE THIS
    max_tokens: 4000,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: userInput }],
  }),
});
```

---

## UI THEME (App.css)

Design: Dark industrial theme
Fonts:  Syne (UI text) + JetBrains Mono (code) — both from Google Fonts

Key CSS variables:
  --bg-base:      #080810   (page background)
  --bg-surface:   #0f0f1a   (cards, panels)
  --bg-elevated:  #161625   (slightly raised elements)
  --accent:       #7c6af7   (primary purple)
  --accent-glow:  rgba(124, 106, 247, 0.15)
  --green:        #3dd68c   (pass / success)
  --red:          #f05c5c   (fail / error)
  --amber:        #f5a623   (warning / recording)
  --text-primary: #e8e8f0
  --text-secondary:#8888a8
  --text-muted:   #55556a
  --text-code:    #c0b8ff
  --border:       rgba(255,255,255,0.07)

Global CSS classes:
  .btn              base button style
  .btn-primary      accent purple background
  .btn-secondary    elevated background with border
  .btn-success      green tinted
  .btn-danger       red tinted
  .btn-sm / .btn-lg size variants
  .code-block       monospace code display box
  .section-label    uppercase muted small label
  .spinner          rotating loading indicator
  .animate-in       fade-up entrance animation

---

## PAGES SUMMARY

### RecordPage.js
- State: mode (text/voice/screen), textInput, generatedScript, apiKey
- Text mode: <textarea> for plain English steps
- Voice mode: window.SpeechRecognition, continuous listening
- Screen mode: navigator.mediaDevices.getDisplayMedia + MediaRecorder
- On generate: calls Anthropic API directly, strips markdown fences from response
- On save: POST /api/scripts → navigates to ScriptsPage

### ScriptsPage.js
- Left panel: script list with search, shows name + step count + date
- Right panel: code viewer for selected script
- Actions: Run Test (→ RunnerPage), Delete (DELETE /api/scripts/:name)

### RunnerPage.js
- Opens EventSource to /api/run/:name on "Run Test" click
- Parses stdout lines for [STEP N] PASS/FAIL patterns
- Left panel: step cards with green ✓ or red ✗ icons
- Right panel: scrolling terminal-style live log
- Top banner: TEST PASS or TEST FAIL with pass rate percentage
- Stop button closes EventSource (server detects client disconnect + kills process)

### SetupPage.js
- On mount: GET /api/deps → shows Python and Playwright status
- Auto-install: EventSource to /api/install → streams pip progress
- Shows 3-tier architecture diagram

---

## COMMON ISSUES AND FIXES

| Problem                          | Cause                        | Fix                                      |
|----------------------------------|------------------------------|------------------------------------------|
| "python not found"               | Python not in PATH           | Reinstall Python, check "Add to PATH"    |
| "Server offline" banner          | Backend not running          | Run npm start, check terminal for errors |
| Scripts not saving               | data/scripts/ missing        | Server creates it — restart server       |
| Chrome doesn't open on Run       | Playwright not installed     | python -m playwright install chromium    |
| API key error on generate        | Wrong key or no credits      | Check console.anthropic.com              |
| Port 3000 in use                 | Another React app running    | Kill it or change PORT in client         |
| SSE stream cuts off early        | Proxy timeout                | Add timeout:0 to Express SSE response    |
| CORS error on API call           | Missing header               | Add anthropic-dangerous-direct-browser-access: true |

---

## WHAT HAS BEEN BUILT SO FAR

- [x] Full project structure created
- [x] Express backend with all API routes
- [x] React frontend with 4 pages
- [x] Dark UI theme with CSS variables
- [x] Claude AI integration for script generation
- [x] Voice input via Web Speech API
- [x] Screen recording via MediaRecorder
- [x] Playwright script execution with live SSE streaming
- [x] Per-step PASS/FAIL parsing and display
- [x] Dependency checker and auto-installer
- [x] Windows + Mac/Linux platform detection

## WHAT COULD BE ADDED NEXT

- [ ] Script editing in the browser (CodeMirror editor)
- [ ] Test history / run logs saved to disk
- [ ] Schedule tests to run automatically
- [ ] Multiple browser support (Firefox, Safari via Playwright)
- [ ] Screenshot capture on test failure
- [ ] Export test results as PDF/HTML report
- [ ] Headless mode toggle (run Chrome invisibly)
- [ ] Environment variables support (.env files for test data)

---

## SESSION NOTES
# Add notes here when something important happens during development
# Format: [DATE] - note
# Example: [2025-05-04] - Fixed SSE timeout issue on Windows