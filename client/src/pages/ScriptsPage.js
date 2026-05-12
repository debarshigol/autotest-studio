import React, { useState, useEffect } from 'react';

export default function ScriptsPage({ scripts, selected, onRefresh, onRun }) {
  const [active, setActive] = useState(selected || scripts[0] || null);
  const [search, setSearch] = useState('');

  useEffect(() => { if (selected) setActive(selected); }, [selected]);

  const filtered = scripts.filter(s => s.name.toLowerCase().includes(search.toLowerCase()));

  const handleDelete = async (script) => {
    if (!window.confirm(`Delete "${script.name}"?`)) return;
    try {
      await fetch(`/api/scripts/${encodeURIComponent(script.name)}`, { method: 'DELETE' });
      onRefresh();
      if (active?.name === script.name) setActive(null);
    } catch (e) { alert('Delete failed: ' + e.message); }
  };

  const countSteps = content => (content?.match(/# Step \d+/gi) || content?.match(/\[STEP \d+\]/g) || []).length || (content?.match(/try:/g) || []).length;
  const formatDate = d => { try { return new Date(d).toLocaleDateString(); } catch { return ''; } };

  return (
    <div style={{ display: 'flex', height: 'calc(100vh - var(--topbar-h))', overflow: 'hidden' }}>
      {/* List */}
      <div style={{ width: 260, borderRight: '1px solid var(--border)', background: 'var(--bg-surface)', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
        <div style={{ padding: '16px 14px 12px', borderBottom: '1px solid var(--border)' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 10 }}>
            Saved Scripts <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>({scripts.length})</span>
          </div>
          <input type="text" placeholder="Search..." value={search} onChange={e => setSearch(e.target.value)} style={{ fontSize: 12 }} />
        </div>
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {filtered.length === 0 ? (
            <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              No scripts yet.<br />Go to Record to create one.
            </div>
          ) : filtered.map(s => {
            const isActive = active?.name === s.name;
            return (
              <div key={s.name} onClick={() => setActive(s)}
                style={{ padding: '12px 14px', cursor: 'pointer', borderBottom: '1px solid var(--border)', background: isActive ? 'var(--accent-glow)' : 'transparent', borderLeft: `3px solid ${isActive ? 'var(--accent)' : 'transparent'}` }}>
                <div style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: isActive ? 600 : 400, marginBottom: 3, wordBreak: 'break-all' }}>
                  {s.name}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {countSteps(s.content)} steps · {formatDate(s.createdAt)}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Viewer */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {!active ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12, color: 'var(--text-muted)' }}>
            <div style={{ fontSize: 40 }}>◈</div>
            <div style={{ fontSize: 14 }}>Select a script to view</div>
          </div>
        ) : (
          <>
            <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border)', background: 'var(--bg-surface)', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>{active.name}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{countSteps(active.content)} steps · saved on server</div>
              </div>
              <button className="btn btn-success" onClick={() => onRun(active)}>▶ Run Test</button>
              <button className="btn btn-danger btn-sm" onClick={() => handleDelete(active)}>✕ Delete</button>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: 20 }}>
              <div className="code-block">{active.content}</div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
