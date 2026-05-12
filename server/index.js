process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { spawn, exec } = require('child_process');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = 4000;

const GROQ_MODEL = 'llama-3.3-70b-versatile';

const SYSTEM_PROMPT = `You are an expert test automation engineer. Convert user-described test steps into a complete, working Playwright (Python) test script.

Rules:
1. Use playwright.sync_api — NOT async
2. Each step must have a comment explaining what it does
3. Add proper waits and assertions
4. Wrap everything in a single run_test() function
5. Track results in a list, use try/except per step
6. Print: [STEP N] PASS: <description>  OR  [STEP N] FAIL: <description> - <error>
7. At the very end print: TEST RESULT: PASS  or  TEST RESULT: FAIL
8. Return ONLY raw Python code — no markdown fences, no explanation.
9. ALWAYS launch the browser using the existing Chrome installation like this:
   browser = p.chromium.launch(executable_path=r"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", headless=False)
   Never use p.chromium.launch() without executable_path.`;

// On Windows use "python" / "pip", on Mac/Linux use "python3" / "pip3"
const PYTHON = process.platform === 'win32' ? 'python' : 'python3';
const PIP    = process.platform === 'win32' ? 'pip'    : 'pip3';

// Storage directories
const SCRIPTS_DIR   = path.join(__dirname, 'data', 'scripts');
const RECORDINGS_DIR = path.join(__dirname, 'data', 'recordings');
[SCRIPTS_DIR, RECORDINGS_DIR].forEach(d => fs.mkdirSync(d, { recursive: true }));

app.use(cors());
app.use(express.json({ limit: '50mb' }));

// ─── SCRIPTS ────────────────────────────────────────────────────────────────

// GET all scripts
app.get('/api/scripts', (req, res) => {
  try {
    const files = fs.readdirSync(SCRIPTS_DIR).filter(f => f.endsWith('.py'));
    const scripts = files.map(f => {
      const filePath = path.join(SCRIPTS_DIR, f);
      const stat = fs.statSync(filePath);
      return {
        id: f.replace('.py', ''),
        name: f,
        path: filePath,
        content: fs.readFileSync(filePath, 'utf8'),
        createdAt: stat.birthtime,
        size: stat.size,
      };
    }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json({ scripts });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST save a script
app.post('/api/scripts', (req, res) => {
  try {
    const { name, content } = req.body;
    if (!name || !content) return res.status(400).json({ error: 'name and content required' });
    const safeName = name.endsWith('.py') ? name : name + '.py';
    const filePath = path.join(SCRIPTS_DIR, safeName);
    fs.writeFileSync(filePath, content, 'utf8');
    res.json({ success: true, name: safeName, path: filePath });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// DELETE a script
app.delete('/api/scripts/:name', (req, res) => {
  try {
    const filePath = path.join(SCRIPTS_DIR, req.params.name);
    if (!filePath.startsWith(SCRIPTS_DIR)) return res.status(400).json({ error: 'Invalid path' });
    fs.unlinkSync(filePath);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ─── RUN SCRIPT (Server-Sent Events for live streaming) ──────────────────────

app.get('/api/run/:name', (req, res) => {
  const scriptPath = path.join(SCRIPTS_DIR, req.params.name);
  if (!fs.existsSync(scriptPath)) {
    return res.status(404).json({ error: 'Script not found' });
  }

  // Set up SSE
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const send = (type, data) => {
    res.write(`data: ${JSON.stringify({ type, data })}\n\n`);
  };

  send('start', `Running: ${req.params.name}`);

  const child = spawn(PYTHON, [scriptPath], { shell: true });

  child.stdout.on('data', d => send('stdout', d.toString()));
  child.stderr.on('data', d => send('stderr', d.toString()));
  child.on('close', code => {
    send('exit', { code, success: code === 0 });
    res.end();
  });
  child.on('error', err => {
    send('error', err.message);
    res.end();
  });

  // If client disconnects, kill the process
  req.on('close', () => {
    try { child.kill(); } catch (_) {}
  });
});

// ─── CHECK DEPENDENCIES ──────────────────────────────────────────────────────

app.get('/api/deps', async (req, res) => {
  const check = (cmd) => new Promise(resolve => {
    exec(cmd, { shell: true }, (err, stdout) => resolve(err ? null : stdout.trim()));
  });
  const python = await check(`${PYTHON} --version`);
  const playwright = await check(`${PYTHON} -m playwright --version`);
  res.json({ python, playwright });
});

// ─── INSTALL PLAYWRIGHT (SSE) ─────────────────────────────────────────────────

app.get('/api/install', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const send = (data) => res.write(`data: ${JSON.stringify({ log: data })}\n\n`);

  const step1 = spawn(PIP, ['install', 'playwright'], { shell: true });
  step1.stdout.on('data', d => send(d.toString()));
  step1.stderr.on('data', d => send(d.toString()));
  step1.on('close', code => {
    if (code !== 0) { send('ERROR: pip install failed'); res.end(); return; }
    send('✓ Playwright installed. Installing Chromium browser...');
    const step2 = spawn(PYTHON, ['-m', 'playwright', 'install', 'chromium'], { shell: true });
    step2.stdout.on('data', d => send(d.toString()));
    step2.stderr.on('data', d => send(d.toString()));
    step2.on('close', c => {
      send(c === 0 ? 'DONE' : 'ERROR: browser install failed');
      res.end();
    });
  });
});

// ─── AI SCRIPT GENERATION (Groq + Gemini) ────────────────────────────────────

const GEMINI_MODEL = 'gemini-1.5-flash';

async function callGroq(prompt, apiKey) {
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: GROQ_MODEL, max_tokens: 4000,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: `Convert these test steps into a Playwright Python script:\n\n${prompt}` },
      ],
    }),
  });
  const text = await response.text();
  console.log('[Groq] status:', response.status, '| preview:', text.slice(0, 200));
  let data;
  try { data = JSON.parse(text); } catch (_) {
    throw new Error('Groq blocked by network (status ' + response.status + '). Try Google Gemini instead.');
  }
  if (data.error) throw new Error(data.error.message);
  return data.choices[0].message.content;
}

async function callGemini(prompt, apiKey) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts: [{ text: `Convert these test steps into a Playwright Python script:\n\n${prompt}` }] }],
    }),
  });
  const text = await response.text();
  console.log('[Gemini] status:', response.status, '| preview:', text.slice(0, 200));
  let data;
  try { data = JSON.parse(text); } catch (_) {
    throw new Error('Gemini blocked by network (status ' + response.status + '). Check your API key or network.');
  }
  if (data.error) throw new Error(data.error.message);
  return data.candidates[0].content.parts[0].text;
}

app.post('/api/generate', async (req, res) => {
  const { prompt, apiKey, provider } = req.body;
  if (!prompt || !apiKey) return res.status(400).json({ error: 'prompt and apiKey required' });
  try {
    const raw = provider === 'gemini' ? await callGemini(prompt, apiKey) : await callGroq(prompt, apiKey);
    const script = raw.replace(/```python\n?/g, '').replace(/```\n?/g, '').trim();
    res.json({ script });
  } catch (e) {
    console.log('[Generate] error:', e.message);
    res.status(500).json({ error: e.message });
  }
});

// ─── HEALTH CHECK ────────────────────────────────────────────────────────────

app.get('/api/health', (_, res) => res.json({ ok: true, platform: process.platform }));

// ─── START ───────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`\n✅ AutoTest Studio server running at http://localhost:${PORT}`);
  console.log(`   Scripts stored in: ${SCRIPTS_DIR}\n`);
});
