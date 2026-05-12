import React, { useState, useEffect } from 'react';

export default function SetupPage() {
  const [deps, setDeps] = useState(null);
  const [installing, setInstalling] = useState(false);
  const [logs, setLogs] = useState([]);
  const [done, setDone] = useState(false);

  useEffect(() => { checkDeps(); }, []);

  const checkDeps = async () => {
    try {
      const r = await fetch('/api/deps');
      const d = await r.json();
      setDeps(d);
    } catch { setDeps({ python: null, playwright: null }); }
  };

  const install = () => {
    setInstalling(true); setLogs([]);
    const es = new EventSource('/api/install');
    es.onmessage = (e) => {
      const { log } = JSON.parse(e.data);
      setLogs(prev => [...prev, log]);
      if (log === 'DONE') { setDone(true); setInstalling(false); es.close(); checkDeps(); }
      if (log.startsWith('ERROR')) { setInstalling(false); es.close(); }
    };
    es.onerror = () => { setInstalling(false); es.close(); };
  };

  const StatusRow = ({ ok, label }) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px', background: ok ? 'var(--green-dim)' : 'var(--red-dim)', border: `1px solid ${ok ? 'rgba(61,214,140,0.2)' : 'rgba(240,92,92,0.2)'}`, borderRadius: 'var(--radius-md)', marginBottom: 10 }}>
      <span style={{ fontSize: 16, color: ok ? 'var(--green)' : 'var(--red)' }}>{ok ? '✓' : '✗'}</span>
      <div>
        <div style={{ fontSize: 13, fontWeight: 600, color: ok ? 'var(--green)' : 'var(--red)' }}>{label}</div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{ok ? 'Installed and ready' : 'Not found'}</div>
      </div>
    </div>
  );

  return (
    <div style={{ padding: '40px 32px', maxWidth: 600, margin: '0 auto' }}>
      <h1 style={{ fontSize: 26, fontWeight: 800, marginBottom: 8 }}>Setup</h1>
      <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginBottom: 32 }}>
        The backend server needs Python and Playwright installed to execute test scripts.
      </p>

      <div className="section-label">Dependency Status</div>
      {!deps ? (
        <div style={{ color: 'var(--text-muted)', fontSize: 13 }}><span className="spinner" /> Checking...</div>
      ) : (
        <>
          <StatusRow ok={!!deps.python} label={deps.python || 'Python not found'} />
          <StatusRow ok={!!deps.playwright} label={deps.playwright ? `Playwright ${deps.playwright}` : 'Playwright not installed'} />
        </>
      )}

      {deps && !deps.playwright && (
        <div style={{ marginTop: 24 }}>
          <button className="btn btn-primary btn-lg" onClick={install} disabled={installing}>
            {installing ? <><span className="spinner" /> Installing Playwright...</> : '⚡ Auto-Install Playwright'}
          </button>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8 }}>
            Runs pip install playwright + downloads Chromium (~150 MB)
          </div>
        </div>
      )}

      {logs.length > 0 && (
        <div style={{ marginTop: 20, background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', padding: 16, fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-code)', maxHeight: 200, overflowY: 'auto', lineHeight: 1.7 }}>
          {logs.map((l, i) => <div key={i} style={{ color: l.startsWith('ERROR') ? 'var(--red)' : l === 'DONE' ? 'var(--green)' : 'var(--text-code)' }}>{l}</div>)}
        </div>
      )}

      {(done || deps?.playwright) && (
        <div style={{ marginTop: 20, padding: '12px 16px', background: 'var(--green-dim)', border: '1px solid rgba(61,214,140,0.2)', borderRadius: 'var(--radius-md)', fontSize: 13, color: 'var(--green)' }}>
          ✓ All dependencies ready. You can now run test scripts.
        </div>
      )}

      <div style={{ marginTop: 40, padding: 20, background: 'var(--bg-surface)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)' }}>
        <div className="section-label">Manual Install Commands</div>
        <div className="code-block">{`# Windows\npip install playwright\npython -m playwright install chromium\n\n# Mac / Linux\npip3 install playwright\npython3 -m playwright install chromium`}</div>
      </div>

      <div style={{ marginTop: 20, padding: 20, background: 'var(--bg-surface)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)' }}>
        <div className="section-label">Architecture</div>
        <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.8 }}>
          <div>🌐 <strong style={{ color: 'var(--text-primary)' }}>Browser (React)</strong> — localhost:3000</div>
          <div style={{ marginLeft: 20, color: 'var(--text-muted)', fontSize: 12 }}>UI, AI generation, voice/screen input</div>
          <div style={{ marginLeft: 24, color: 'var(--text-muted)' }}>↕ REST + SSE</div>
          <div>⚙ <strong style={{ color: 'var(--text-primary)' }}>Backend (Express)</strong> — localhost:4000</div>
          <div style={{ marginLeft: 20, color: 'var(--text-muted)', fontSize: 12 }}>File storage, script execution, live streaming</div>
          <div style={{ marginLeft: 24, color: 'var(--text-muted)' }}>↕ spawn()</div>
          <div>🎭 <strong style={{ color: 'var(--text-primary)' }}>Playwright</strong> — runs Chrome on your machine</div>
        </div>
      </div>
    </div>
  );
}
