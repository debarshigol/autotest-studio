import React, { useState, useRef, useEffect } from 'react';

const ANTHROPIC_MODEL = 'claude-sonnet-4-20250514';

const SYSTEM_PROMPT = `You are an expert test automation engineer. Convert user-described test steps into a complete, working Playwright (Python) test script.

Rules:
1. Use playwright.sync_api — NOT async
2. Each step must have a comment explaining what it does
3. Add proper waits and assertions
4. Wrap everything in a single run_test() function
5. Track results in a list, use try/except per step
6. Print: [STEP N] PASS: <description>  OR  [STEP N] FAIL: <description> - <error>
7. At the very end print: TEST RESULT: PASS  or  TEST RESULT: FAIL
8. Return ONLY raw Python code — no markdown fences, no explanation.`;

export default function RecordPage({ onScriptGenerated }) {
  const [mode, setMode] = useState('text');
  const [textInput, setTextInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedScript, setGeneratedScript] = useState('');
  const [scriptName, setScriptName] = useState('');
  const [error, setError] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('anthropic_key') || '');
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [saveStatus, setSaveStatus] = useState('');

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => () => {
    clearInterval(timerRef.current);
    if (recognitionRef.current) recognitionRef.current.stop();
  }, []);

  const saveKey = () => { localStorage.setItem('anthropic_key', apiKey); setShowKeyInput(false); };

  // ── Screen recording ──────────────────────────────────────────────────────
  const startScreenRecording = async () => {
    try {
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
    if (mediaRecorderRef.current) mediaRecorderRef.current.stop();
    clearInterval(timerRef.current);
    setIsRecording(false);
  };

  // ── Voice input ───────────────────────────────────────────────────────────
  const startVoice = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { setError('Speech recognition not supported. Try Chrome.'); return; }
    const r = new SR();
    r.continuous = true; r.interimResults = true; r.lang = 'en-US';
    r.onresult = e => {
      let t = '';
      for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript + ' ';
      setVoiceTranscript(t.trim());
    };
    r.onerror = e => { setError('Voice error: ' + e.error); setIsListening(false); };
    r.onend = () => setIsListening(false);
    r.start();
    recognitionRef.current = r;
    setIsListening(true);
    setVoiceTranscript('');
  };

  const stopVoice = () => {
    if (recognitionRef.current) recognitionRef.current.stop();
    setIsListening(false);
    if (voiceTranscript) setTextInput(prev => prev + (prev ? '\n' : '') + voiceTranscript);
  };

  // ── AI generation ─────────────────────────────────────────────────────────
  const generateScript = async () => {
    const input = (mode === 'voice' ? voiceTranscript : textInput).trim();
    if (!input) { setError('Please provide test steps first.'); return; }
    if (!apiKey) { setShowKeyInput(true); setError('API key required.'); return; }
    setIsGenerating(true); setError(''); setGeneratedScript('');
    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: ANTHROPIC_MODEL,
          max_tokens: 4000,
          system: SYSTEM_PROMPT,
          messages: [{ role: 'user', content: `Convert these test steps into a Playwright Python script:\n\n${input}` }],
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error.message);
      const script = data.content[0].text.replace(/```python\n?/g, '').replace(/```\n?/g, '').trim();
      setGeneratedScript(script);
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

  return (
    <div style={{ padding: '28px 32px', maxWidth: 960, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em' }}>Record Test Flow</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 6 }}>
          Describe your test steps via text, voice, or screen recording. Claude AI will generate a Playwright script.
        </p>
      </div>

      {/* API Key banner */}
      {!apiKey && (
        <div style={{ padding: '12px 16px', background: 'var(--amber-dim)', border: '1px solid rgba(245,166,35,0.25)', borderRadius: 'var(--radius-md)', marginBottom: 20, display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 13, color: 'var(--amber)', flex: 1 }}>⚠ Anthropic API key required to generate scripts</span>
          <button className="btn btn-sm" style={{ background: 'var(--amber)', color: '#000' }} onClick={() => setShowKeyInput(true)}>Add Key</button>
        </div>
      )}

      {showKeyInput && (
        <div style={{ padding: 16, background: 'var(--bg-panel)', border: '1px solid var(--border-accent)', borderRadius: 'var(--radius-lg)', marginBottom: 20 }}>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 10 }}>
            Enter your Anthropic API key — stored in browser localStorage only, never sent to our server.
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <input type="password" value={apiKey} onChange={e => setApiKey(e.target.value)} placeholder="sk-ant-..." style={{ flex: 1 }} onKeyDown={e => e.key === 'Enter' && saveKey()} />
            <button className="btn btn-primary" onClick={saveKey}>Save</button>
            <button className="btn btn-secondary" onClick={() => setShowKeyInput(false)}>Cancel</button>
          </div>
        </div>
      )}

      {/* Mode selector */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 24, flexWrap: 'wrap' }}>
        {[{ id: 'text', icon: '✎', label: 'Text Steps' }, { id: 'voice', icon: '◎', label: 'Voice Input' }, { id: 'screen', icon: '⬜', label: 'Screen Record' }].map(m => (
          <button key={m.id} onClick={() => setMode(m.id)} className="btn"
            style={{ background: mode === m.id ? 'var(--accent-glow)' : 'var(--bg-elevated)', color: mode === m.id ? 'var(--accent)' : 'var(--text-secondary)', border: `1px solid ${mode === m.id ? 'var(--accent-border)' : 'var(--border)'}` }}>
            <span>{m.icon}</span>{m.label}
          </button>
        ))}
        <div style={{ marginLeft: 'auto' }}>
          <button className="btn btn-secondary btn-sm" onClick={() => setShowKeyInput(true)}>
            {apiKey ? '✓ API Key Set' : 'Set API Key'}
          </button>
        </div>
      </div>

      {/* Input panel */}
      <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-xl)', padding: 24, marginBottom: 20 }}>

        {mode === 'text' && (
          <>
            <div className="section-label">Test Steps — plain English</div>
            <textarea value={textInput} onChange={e => setTextInput(e.target.value)}
              placeholder={`Example:\n1. Open https://example.com/login\n2. Enter username "admin" in the email field\n3. Enter password "password123"\n4. Click the Login button\n5. Verify the dashboard heading "Welcome back" is visible\n6. Check the logout button is present`}
              style={{ minHeight: 200, background: 'var(--bg-base)' }} />
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8 }}>
              Tip: Be specific about element text, URLs, and what you are verifying.
            </div>
          </>
        )}

        {mode === 'voice' && (
          <>
            <div className="section-label">Voice Narration</div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20, padding: '20px 0' }}>
              <div style={{ position: 'relative' }}>
                <button onClick={isListening ? stopVoice : startVoice}
                  style={{ width: 80, height: 80, borderRadius: '50%', background: isListening ? 'var(--red-dim)' : 'var(--accent-glow)', border: `2px solid ${isListening ? 'var(--red)' : 'var(--accent)'}`, cursor: 'pointer', fontSize: 26, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {isListening ? '⏹' : '🎤'}
                </button>
                {isListening && <div style={{ position: 'absolute', inset: -4, borderRadius: '50%', border: '2px solid var(--red)', opacity: 0.5, animation: 'pulse-ring 1.5s ease-out infinite' }} />}
              </div>
              <div style={{ fontSize: 14, color: isListening ? 'var(--red)' : 'var(--text-secondary)', animation: isListening ? 'blink 1s infinite' : 'none' }}>
                {isListening ? '● Recording... Click to stop' : 'Click to start voice recording'}
              </div>
              {voiceTranscript && (
                <div style={{ width: '100%', padding: 14, background: 'var(--bg-base)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}>
                  <div className="section-label">Transcript</div>
                  <div style={{ fontSize: 13, fontFamily: 'var(--font-mono)', lineHeight: 1.7, color: 'var(--text-primary)' }}>{voiceTranscript}</div>
                </div>
              )}
            </div>
          </>
        )}

        {mode === 'screen' && (
          <>
            <div className="section-label">Screen Recording</div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20, padding: '20px 0' }}>
              <button onClick={isRecording ? stopScreenRecording : startScreenRecording}
                className={`btn btn-lg ${isRecording ? 'btn-danger' : 'btn-primary'}`}>
                {isRecording ? `⏹ Stop Recording (${fmt(recordingTime)})` : '● Start Screen Recording'}
              </button>
              {isRecording && (
                <div style={{ padding: '8px 16px', borderRadius: 100, background: 'var(--red-dim)', border: '1px solid rgba(240,92,92,0.3)', fontSize: 13, color: 'var(--red)', animation: 'blink 1.5s infinite' }}>
                  ● RECORDING {fmt(recordingTime)}
                </div>
              )}
              <div style={{ width: '100%' }}>
                <div className="section-label" style={{ marginTop: 8 }}>Describe what you recorded</div>
                <textarea value={textInput} onChange={e => setTextInput(e.target.value)}
                  placeholder="After recording, describe the steps:\n1. Opened https://app.example.com\n2. Clicked the Login button\n..."
                  style={{ minHeight: 120, background: 'var(--bg-base)' }} />
              </div>
            </div>
          </>
        )}
      </div>

      {/* Generate */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 24, alignItems: 'center' }}>
        <button className="btn btn-primary btn-lg" onClick={generateScript}
          disabled={isGenerating || (!textInput.trim() && !voiceTranscript.trim())} style={{ minWidth: 220 }}>
          {isGenerating ? <><span className="spinner" /> Generating...</> : '⚡ Generate Script with AI'}
        </button>
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Claude AI converts your steps → Playwright Python</span>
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
