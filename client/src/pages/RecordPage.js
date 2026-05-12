import React, { useState, useRef, useEffect } from 'react';

const PROVIDERS = {
  groq:   { label: 'Groq (Llama)', storageKey: 'groq_key',    placeholder: 'gsk_...',   hint: 'Free at console.groq.com' },
  gemini: { label: 'Google Gemini', storageKey: 'gemini_key', placeholder: 'AIza...', hint: 'Free at aistudio.google.com' },
};

export default function RecordPage({ onScriptGenerated }) {
  const [mode, setMode] = useState('text');
  const [provider, setProvider] = useState(() => localStorage.getItem('ai_provider') || 'groq');
  const [textInput, setTextInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedScript, setGeneratedScript] = useState('');
  const [scriptName, setScriptName] = useState('');
  const [error, setError] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [recordedFile, setRecordedFile] = useState(null);
  const [apiKey, setApiKey] = useState(() => localStorage.getItem(PROVIDERS[localStorage.getItem('ai_provider') || 'groq'].storageKey) || '');
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [saveStatus, setSaveStatus] = useState('');

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  useEffect(() => () => {
    clearInterval(timerRef.current);
    if (recordedFile) URL.revokeObjectURL(recordedFile.url);
  }, []);

  const switchProvider = (p) => {
    setProvider(p);
    localStorage.setItem('ai_provider', p);
    setApiKey(localStorage.getItem(PROVIDERS[p].storageKey) || '');
    setShowKeyInput(false);
    setError('');
  };

  const saveKey = () => {
    localStorage.setItem(PROVIDERS[provider].storageKey, apiKey);
    setShowKeyInput(false);
  };

  // ── Screen recording ──────────────────────────────────────────────────────
  const startScreenRecording = async () => {
    try {
      setRecordedFile(null);
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      const mr = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9' });
      chunksRef.current = [];
      mr.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.onstop = () => stream.getTracks().forEach(t => t.stop());
      mr.start(1000);
      mediaRecorderRef.current = mr;
      setIsRecording(true);
      setRecordingTime(0);
      timerRef.current = setInterval(() => setRecordingTime(t => t + 1), 1000);
    } catch (e) { setError('Could not start recording: ' + e.message); }
  };

  const stopScreenRecording = () => {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.addEventListener('stop', () => {
        const blob = new Blob(chunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const duration = recordingTime;
        const sizeMB = (blob.size / (1024 * 1024)).toFixed(1);
        const filename = `recording_${Date.now()}.webm`;
        setRecordedFile({ url, filename, sizeMB, duration });
      });
    }
    clearInterval(timerRef.current);
    setIsRecording(false);
  };

  // ── AI generation ─────────────────────────────────────────────────────────
  const generateScript = async () => {
    const input = textInput.trim();
    if (!input) { setError('Please provide test steps first.'); return; }
    if (!apiKey) { setShowKeyInput(true); setError('API key required.'); return; }
    setIsGenerating(true); setError(''); setGeneratedScript('');
    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: input, apiKey, provider }),
      });
      const text = await res.text();
      let data;
      try { data = JSON.parse(text); } catch (_) {
        throw new Error('Backend server is not running. Please run: npm start');
      }
      if (data.error) throw new Error(data.error);
      setGeneratedScript(data.script);
      setScriptName(`test_${Date.now()}.py`);
    } catch (e) { setError('Generation failed: ' + e.message); }
    finally { setIsGenerating(false); }
  };

  // ── Save to backend ───────────────────────────────────────────────────────
  const saveScript = async () => {
    if (!generatedScript) return;
    const name = (scriptName || `test_${Date.now()}`).replace(/\.py$/, '') + '.py';
    try {
      const res = await fetch('/api/scripts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, content: generatedScript }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus(''), 2000);
      onScriptGenerated({ name, content: generatedScript, createdAt: new Date() });
    } catch (e) { setError('Save failed: ' + e.message); }
  };

  const fmt = s => `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;
  const prov = PROVIDERS[provider];

  return (
    <div style={{ padding: '28px 32px', maxWidth: 960, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em' }}>Record Test Flow</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 6 }}>
          Describe your test steps via text or screen recording. AI will generate a Playwright script.
        </p>
      </div>

      {/* Provider selector */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20, padding: '12px 16px', background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)' }}>
        <span style={{ fontSize: 12, color: 'var(--text-muted)', marginRight: 4 }}>AI PROVIDER</span>
        {Object.entries(PROVIDERS).map(([key, p]) => (
          <button key={key} onClick={() => switchProvider(key)} className="btn btn-sm"
            style={{ background: provider === key ? 'var(--accent-glow)' : 'var(--bg-elevated)', color: provider === key ? 'var(--accent)' : 'var(--text-secondary)', border: `1px solid ${provider === key ? 'var(--accent-border)' : 'var(--border)'}` }}>
            {provider === key ? '● ' : ''}{p.label}
          </button>
        ))}
        <div style={{ marginLeft: 'auto' }}>
          <button className="btn btn-secondary btn-sm" onClick={() => setShowKeyInput(v => !v)}>
            {apiKey ? `✓ ${prov.label} Key Set` : `Set ${prov.label} Key`}
          </button>
        </div>
      </div>

      {/* API Key banner */}
      {!apiKey && (
        <div style={{ padding: '12px 16px', background: 'var(--amber-dim)', border: '1px solid rgba(245,166,35,0.25)', borderRadius: 'var(--radius-md)', marginBottom: 20, display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 13, color: 'var(--amber)', flex: 1 }}>⚠ {prov.label} API key required to generate scripts — {prov.hint}</span>
          <button className="btn btn-sm" style={{ background: 'var(--amber)', color: '#000' }} onClick={() => setShowKeyInput(true)}>Add Key</button>
        </div>
      )}

      {showKeyInput && (
        <div style={{ padding: 16, background: 'var(--bg-panel)', border: '1px solid var(--border-accent)', borderRadius: 'var(--radius-lg)', marginBottom: 20 }}>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 10 }}>
            Enter your <strong>{prov.label}</strong> API key — {prov.hint}
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <input type="password" value={apiKey} onChange={e => setApiKey(e.target.value)}
              placeholder={prov.placeholder} style={{ flex: 1 }} onKeyDown={e => e.key === 'Enter' && saveKey()} />
            <button className="btn btn-primary" onClick={saveKey}>Save</button>
            <button className="btn btn-secondary" onClick={() => setShowKeyInput(false)}>Cancel</button>
          </div>
        </div>
      )}

      {/* Mode selector */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 24 }}>
        {[{ id: 'text', icon: '✎', label: 'Text Steps' }, { id: 'screen', icon: '⬜', label: 'Screen Record' }].map(m => (
          <button key={m.id} onClick={() => setMode(m.id)} className="btn"
            style={{ background: mode === m.id ? 'var(--accent-glow)' : 'var(--bg-elevated)', color: mode === m.id ? 'var(--accent)' : 'var(--text-secondary)', border: `1px solid ${mode === m.id ? 'var(--accent-border)' : 'var(--border)'}` }}>
            <span>{m.icon}</span>{m.label}
          </button>
        ))}
      </div>

      {/* Input panel */}
      <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-xl)', padding: 24, marginBottom: 20 }}>
        {mode === 'text' && (
          <>
            <div className="section-label">Test Steps — plain English</div>
            <textarea value={textInput} onChange={e => setTextInput(e.target.value)}
              placeholder={`Example:\n1. Open https://example.com/login\n2. Enter username "admin" in the email field\n3. Enter password "password123"\n4. Click the Login button\n5. Verify the dashboard heading "Welcome back" is visible`}
              style={{ minHeight: 200, background: 'var(--bg-base)' }} />
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8 }}>
              Tip: Be specific about element text, URLs, and what you are verifying.
            </div>
          </>
        )}

        {mode === 'screen' && (
          <>
            <div className="section-label">Screen Recording</div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: '20px 0' }}>

              {/* Record / Stop button */}
              <button onClick={isRecording ? stopScreenRecording : startScreenRecording}
                className={`btn btn-lg ${isRecording ? 'btn-danger' : 'btn-primary'}`}>
                {isRecording ? `⏹ Stop Recording (${fmt(recordingTime)})` : '● Start Screen Recording'}
              </button>

              {/* Live recording indicator */}
              {isRecording && (
                <div style={{ padding: '8px 20px', borderRadius: 100, background: 'var(--red-dim)', border: '1px solid rgba(240,92,92,0.3)', fontSize: 13, color: 'var(--red)', animation: 'blink 1.5s infinite' }}>
                  ● RECORDING {fmt(recordingTime)}
                </div>
              )}

              {/* Recorded file card — shown after stopping */}
              {recordedFile && !isRecording && (
                <div style={{ width: '100%', borderRadius: 'var(--radius-md)', border: '1px solid rgba(61,214,140,0.3)', background: 'rgba(61,214,140,0.06)', overflow: 'hidden' }}>
                  {/* Video preview */}
                  <video src={recordedFile.url} controls style={{ width: '100%', maxHeight: 200, display: 'block', background: '#000' }} />
                  {/* File info row */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px' }}>
                    <span style={{ fontSize: 18 }}>🎬</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13, fontFamily: 'var(--font-mono)', color: 'var(--green)' }}>{recordedFile.filename}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                        {fmt(recordedFile.duration)} &nbsp;·&nbsp; {recordedFile.sizeMB} MB &nbsp;·&nbsp; video/webm
                      </div>
                    </div>
                    <span style={{ fontSize: 12, color: 'var(--green)', fontWeight: 600 }}>✓ Captured</span>
                    <a href={recordedFile.url} download={recordedFile.filename}
                      style={{ fontSize: 12, color: 'var(--text-secondary)', textDecoration: 'none', padding: '4px 10px', border: '1px solid var(--border)', borderRadius: 6 }}>
                      ↓ Save
                    </a>
                  </div>
                </div>
              )}

              {/* Description textarea */}
              <div style={{ width: '100%' }}>
                <div className="section-label" style={{ marginTop: 4 }}>
                  {recordedFile ? 'Describe what you recorded (required to generate script)' : 'Describe what you will record'}
                </div>
                <textarea value={textInput} onChange={e => setTextInput(e.target.value)}
                  placeholder="Describe the steps:\n1. Opened https://app.example.com\n2. Clicked the Login button\n..."
                  style={{ minHeight: 120, background: 'var(--bg-base)' }} />
              </div>
            </div>
          </>
        )}
      </div>

      {/* Generate */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 24, alignItems: 'center' }}>
        <button className="btn btn-primary btn-lg" onClick={generateScript}
          disabled={isGenerating || !textInput.trim()} style={{ minWidth: 220 }}>
          {isGenerating ? <><span className="spinner" /> Generating...</> : '⚡ Generate Script with AI'}
        </button>
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{prov.label} converts your steps → Playwright Python</span>
      </div>

      {error && (
        <div style={{ padding: '12px 16px', background: 'var(--red-dim)', border: '1px solid rgba(240,92,92,0.2)', borderRadius: 'var(--radius-md)', color: 'var(--red)', fontSize: 13, marginBottom: 20 }}>
          {error}
        </div>
      )}

      {generatedScript && (
        <div className="animate-in" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-accent)', borderRadius: 'var(--radius-xl)', padding: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
            <div style={{ flex: 1 }}>
              <div className="section-label">Generated Playwright Script</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Review before saving</div>
            </div>
            <input type="text" value={scriptName} onChange={e => setScriptName(e.target.value)} placeholder="script_name.py" style={{ width: 200, fontSize: 13 }} />
            <button className="btn btn-success" onClick={saveScript}>
              {saveStatus === 'saved' ? '✓ Saved!' : '↓ Save Script'}
            </button>
          </div>
          <div className="code-block" style={{ maxHeight: 420, overflow: 'auto' }}>{generatedScript}</div>
        </div>
      )}
    </div>
  );
}
