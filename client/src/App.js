import React, { useState, useEffect } from 'react';
import Topbar from './components/Topbar';
import Sidebar from './components/Sidebar';
import RecordPage from './pages/RecordPage';
import ScriptsPage from './pages/ScriptsPage';
import RunnerPage from './pages/RunnerPage';
import SetupPage from './pages/SetupPage';
import './App.css';

export default function App() {
  const [page, setPage] = useState('record');
  const [scripts, setScripts] = useState([]);
  const [selectedScript, setSelectedScript] = useState(null);
  const [serverOk, setServerOk] = useState(null);

  useEffect(() => {
    checkServer();
    loadScripts();
  }, []);

  const checkServer = async () => {
    try {
      const r = await fetch('/api/health');
      const d = await r.json();
      setServerOk(d.ok);
    } catch {
      setServerOk(false);
    }
  };

  const loadScripts = async () => {
    try {
      const r = await fetch('/api/scripts');
      const d = await r.json();
      setScripts(d.scripts || []);
    } catch {}
  };

  const handleScriptGenerated = (script) => {
    loadScripts();
    setSelectedScript(script);
    setPage('scripts');
  };

  const handleRunScript = (script) => {
    setSelectedScript(script);
    setPage('runner');
  };

  return (
    <div className="app">
      <Topbar serverOk={serverOk} />
      {serverOk === false && (
        <div style={{ padding: '10px 20px', background: 'rgba(240,92,92,0.12)', borderBottom: '1px solid rgba(240,92,92,0.25)', fontSize: 13, color: '#f05c5c', textAlign: 'center' }}>
          ⚠ Cannot reach backend server. Make sure the server is running: <code style={{ fontFamily: 'monospace', background: 'rgba(255,255,255,0.08)', padding: '2px 6px', borderRadius: 4 }}>cd server && npm start</code>
        </div>
      )}
      <div className="app-body">
        <Sidebar page={page} setPage={setPage} scriptCount={scripts.length} />
        <main className="app-main">
          {page === 'record'  && <RecordPage onScriptGenerated={handleScriptGenerated} />}
          {page === 'scripts' && <ScriptsPage scripts={scripts} selected={selectedScript} onRefresh={loadScripts} onRun={handleRunScript} />}
          {page === 'runner'  && <RunnerPage script={selectedScript} onBack={() => setPage('scripts')} />}
          {page === 'setup'   && <SetupPage />}
        </main>
      </div>
    </div>
  );
}
