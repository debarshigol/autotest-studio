const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { spawn, exec } = require('child_process');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = 4000;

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
  const playwright = await check(`${PYTHON} -c "import playwright; print(playwright.__version__)"`);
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

// ─── HEALTH CHECK ────────────────────────────────────────────────────────────

app.get('/api/health', (_, res) => res.json({ ok: true, platform: process.platform }));

// ─── START ───────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`\n✅ AutoTest Studio server running at http://localhost:${PORT}`);
  console.log(`   Scripts stored in: ${SCRIPTS_DIR}\n`);
});
