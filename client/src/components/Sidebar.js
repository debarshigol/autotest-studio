import React from 'react';

const navItems = [
  { id: 'record',  icon: '⬤', label: 'Record',  sub: 'Capture flow' },
  { id: 'scripts', icon: '◈', label: 'Scripts', sub: 'Saved tests' },
  { id: 'runner',  icon: '▶', label: 'Run',     sub: 'Execute tests' },
  { id: 'setup',   icon: '⚙', label: 'Setup',   sub: 'Dependencies' },
];

export default function Sidebar({ page, setPage, scriptCount }) {
  return (
    <aside style={{
      width: 'var(--sidebar-w)', background: 'var(--bg-surface)',
      borderRight: '1px solid var(--border)',
      display: 'flex', flexDirection: 'column',
      padding: '12px 10px', gap: 4, flexShrink: 0,
      minHeight: 'calc(100vh - var(--topbar-h))',
    }}>
      {navItems.map(item => {
        const active = page === item.id;
        return (
          <button
            key={item.id}
            onClick={() => setPage(item.id)}
            style={{
              display: 'flex', alignItems: 'center', gap: 12,
              padding: '10px 12px', borderRadius: 'var(--radius-md)',
              border: 'none', cursor: 'pointer', textAlign: 'left',
              background: active ? 'var(--accent-glow)' : 'transparent',
              borderLeft: `2px solid ${active ? 'var(--accent)' : 'transparent'}`,
              transition: 'all 0.15s',
            }}
            onMouseEnter={e => { if (!active) e.currentTarget.style.background = 'var(--bg-hover)'; }}
            onMouseLeave={e => { if (!active) e.currentTarget.style.background = 'transparent'; }}
          >
            <span style={{ fontSize: 14, color: active ? 'var(--accent)' : 'var(--text-muted)', width: 18, textAlign: 'center' }}>
              {item.icon}
            </span>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, color: active ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                {item.label}
                {item.id === 'scripts' && scriptCount > 0 && (
                  <span style={{ marginLeft: 6, fontSize: 10, background: 'var(--accent-glow)', color: 'var(--accent)', padding: '1px 6px', borderRadius: 100, border: '1px solid var(--accent-border)' }}>
                    {scriptCount}
                  </span>
                )}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1 }}>{item.sub}</div>
            </div>
          </button>
        );
      })}
      <div style={{ flex: 1 }} />
      <div style={{ padding: 12, borderRadius: 'var(--radius-md)', background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
        <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>Powered by</div>
        <div style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600 }}>Claude AI</div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>+ Playwright</div>
      </div>
    </aside>
  );
}
