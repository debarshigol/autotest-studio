import React from 'react';

export default function Topbar({ serverOk }) {
  return (
    <header style={{
      height: 'var(--topbar-h)',
      background: 'var(--bg-surface)',
      borderBottom: '1px solid var(--border)',
      display: 'flex', alignItems: 'center',
      padding: '0 24px', gap: 12, flexShrink: 0,
      position: 'sticky', top: 0, zIndex: 100,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--accent)', boxShadow: '0 0 8px var(--accent)' }} />
        <span style={{ fontWeight: 800, fontSize: 15, letterSpacing: '0.06em', color: 'var(--text-primary)' }}>
          AUTOTEST STUDIO
        </span>
        <span style={{ fontSize: 11, color: 'var(--text-muted)', background: 'var(--bg-elevated)', padding: '2px 8px', borderRadius: 100, border: '1px solid var(--border)', letterSpacing: '0.04em' }}>
          WEB
        </span>
      </div>
      <div style={{ flex: 1 }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <div style={{
          width: 7, height: 7, borderRadius: '50%',
          background: serverOk === null ? 'var(--amber)' : serverOk ? 'var(--green)' : 'var(--red)',
        }} />
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          {serverOk === null ? 'Connecting...' : serverOk ? 'Server online' : 'Server offline'}
        </span>
      </div>
    </header>
  );
}
