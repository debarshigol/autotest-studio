import React, { useState, useRef, useEffect } from 'react';

export default function RunnerPage({ script, onBack }) {
  const [isRunning, setIsRunning] = useState(false);
  const [logs, setLogs] = useState([]);
  const [steps, setSteps] = useState([]);
  const [testResult, setTestResult] = useState(null);
  const [duration, setDuration] = useState(0);
  const logsEndRef = useRef(null);
  const timerRef = useRef(null);
  const startRef = useRef(null);
  const esRef = useRef(null);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  useEffect(() => () => {
    clearInterval(timerRef.current);
    if (esRef.current) esRef.current.close();
  }, []);

  const runTest = () => {
    if (!script) return;
    setLogs([]); setSteps([]); setTestResult(null);
    setIsRunning(true);
    startRef.current = Date.now();
    timerRef.current = setInterval(() => setDuration(Math.floor((Date.now() - startRef.current) / 1000)), 200);

    // Server-Sent Events — real-time streaming from the backend
    const es = new EventSource(`/api/run/${encodeURIComponent(script.name)}`);
    esRef.current = es;

    es.onmessage = (e) => {
      const { type, data } = JSON.parse(e.data);

      if (type === 'stdout' || type === 'stderr' || type === 'start') {
        const text = typeof data === 'string' ? data : '';
        setLogs(prev => [...prev, { type, text }]);

        // Parse step result lines
        const stepMatch = text.match(/\[STEP (\d+)\] (PASS|FAIL): (.+)/);
        if (stepMatch) {
          const num = parseInt(stepMatch[1]);
          setSteps(prev => {
            const next = [...prev];
            next[num - 1] = { step: num, status: stepMatch[2], description: stepMatch[3].split(' - ')[0], error: stepMatch[3].includes(' - ') ? stepMatch[3].split(' - ').slice(1).join(' - ') : null };
            return next;
          });
        }

        // Parse final verdict
        const verdict = text.match(/TEST RESULT: (PASS|FAIL)/);
        if (verdict) setTestResult(verdict[1]);
      }

      if (type === 'exit') {
        clearInterval(timerRef.current);
        setDuration(Math.floor((Date.now() - startRef.current) / 1000));
        setIsRunning(false);
        es.close();
      }

      if (type === 'error') {
        setLogs(prev => [...prev, { type: 'error', text: 'Error: ' + data }]);
        clearInterval(timerRef.current);
        setIsRunning(false);
        es.close();
      }
    };

    es.onerror = () => {
      clearInterval(timerRef.current);
      setIsRunning(false);
      es.close();
    };
  };

  const stopTest = () => {
    if (esRef.current) esRef.current.close();
    clearInterval(timerRef.current);
    setIsRunning(false);
    setLogs(prev => [...prev, { type: 'stderr', text: '\n[Stopped by user]\n' }]);
  };

  const fmt = s => `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;
  const passCount = steps.filter(s => s?.status === 'PASS').length;
  const failCount = steps.filter(s => s?.status === 'FAIL').length;

  return (
    <div style={{ padding: '28px 32px', maxWidth: 1100, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16, marginBottom: 28, flexWrap: 'wrap' }}>
        <button className="btn btn-secondary btn-sm" onClick={onBack}>← Back</button>
        <div style={{ flex: 1 }}>
          <h1 style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>Test Runner</h1>
          {script && <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>{script.name}</div>}
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          {isRunning && (
            <>
              <span style={{ fontSize: 13, color: 'var(--amber)', animation: 'blink 1s infinite' }}>● Running {fmt(duration)}</span>
              <button className="btn btn-danger btn-sm" onClick={stopTest}>⏹ Stop</button>
            </>
          )}
          <button className="btn btn-primary btn-lg" onClick={runTest} disabled={isRunning || !script}>
            {isRunning ? <><span className="spinner" /> Running...</> : '▶ Run Test'}
          </button>
        </div>
      </div>

      {/* Result banner */}
      {testResult && (
        <div className="animate-in" style={{
          padding: '20px 24px', borderRadius: 'var(--radius-xl)', marginBottom: 24,
          background: testResult === 'PASS' ? 'var(--green-dim)' : 'var(--red-dim)',
          border: `1px solid ${testResult === 'PASS' ? 'rgba(61,214,140,0.3)' : 'rgba(240,92,92,0.3)'}`,
          display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap',
        }}>
          <div style={{ fontSize: 36 }}>{testResult === 'PASS' ? '✓' : '✗'}</div>
          <div>
            <div style={{ fontSize: 22, fontWeight: 800, color: testResult === 'PASS' ? 'var(--green)' : 'var(--red)', letterSpacing: '-0.02em' }}>
              TEST {testResult}
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
              {passCount} passed · {failCount} failed · {fmt(duration)} total
            </div>
          </div>
          <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Pass rate</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: testResult === 'PASS' ? 'var(--green)' : 'var(--red)' }}>
              {steps.length > 0 ? Math.round((passCount / steps.length) * 100) : 0}%
            </div>
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        {/* Steps panel */}
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
          <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
            Step Results
          </div>
          <div style={{ maxHeight: 460, overflowY: 'auto' }}>
            {steps.length === 0 && !isRunning && (
              <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                Run the test to see step results
              </div>
            )}
            {steps.map((s, i) => s && (
              <div key={i} style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'flex-start', gap: 12, background: s.status === 'FAIL' ? 'rgba(240,92,92,0.04)' : 'transparent' }}>
                <div style={{ width: 22, height: 22, borderRadius: '50%', flexShrink: 0, marginTop: 1, background: s.status === 'PASS' ? 'var(--green-dim)' : 'var(--red-dim)', border: `1px solid ${s.status === 'PASS' ? 'rgba(61,214,140,0.3)' : 'rgba(240,92,92,0.3)'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: s.status === 'PASS' ? 'var(--green)' : 'var(--red)', fontWeight: 700 }}>
                  {s.status === 'PASS' ? '✓' : '✗'}
                </div>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2 }}>Step {s.step}</div>
                  <div style={{ fontSize: 13, color: s.status === 'PASS' ? 'var(--text-primary)' : 'var(--red)', lineHeight: 1.5 }}>{s.description}</div>
                  {s.error && <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4, fontFamily: 'var(--font-mono)' }}>{s.error}</div>}
                </div>
              </div>
            ))}
            {isRunning && steps.length === 0 && (
              <div style={{ padding: '20px 16px', display: 'flex', gap: 10, alignItems: 'center' }}>
                <span className="spinner" style={{ borderTopColor: 'var(--accent)' }} />
                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Executing steps in browser...</span>
              </div>
            )}
          </div>
        </div>

        {/* Live logs panel */}
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
          <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 8 }}>
            Live Output
            {isRunning && <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--green)', display: 'inline-block', animation: 'blink 1s infinite' }} />}
          </div>
          <div style={{ maxHeight: 460, overflowY: 'auto', padding: '12px 16px', fontFamily: 'var(--font-mono)', fontSize: 11, lineHeight: 1.8 }}>
            {logs.length === 0 && <div style={{ color: 'var(--text-muted)' }}>$ waiting for output...</div>}
            {logs.map((log, i) => (
              <div key={i} style={{ color: log.type === 'stderr' || log.type === 'error' ? 'var(--red)' : log.text.includes('PASS') ? 'var(--green)' : log.text.includes('FAIL') ? 'var(--red)' : 'var(--text-code)', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                {log.text}
              </div>
            ))}
            <div ref={logsEndRef} />
          </div>
        </div>
      </div>
    </div>
  );
}
