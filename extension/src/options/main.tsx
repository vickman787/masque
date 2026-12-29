import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '../lib/theme.css';
import { Icon, Mark } from '../lib/icons';

/** Tier 0 shell for d01. Tier 3 fills this from real traffic; until then, "—". */
function Options() {
  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <aside
        style={{
          width: 232,
          borderRight: '1px solid var(--line)',
          padding: '22px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          flex: 'none',
        }}
      >
        <div className="row" style={{ padding: '0 6px 18px' }}>
          <Mark size={30} />
          <span style={{ fontWeight: 800, fontSize: 19 }}>Masque</span>
        </div>
        {(
          [
            ['home', 'Overview'],
            ['mask', 'Strangers'],
            ['shield', 'Firewall'],
            ['eye', 'Privacy report'],
            ['gear', 'Settings'],
          ] as const
        ).map(([icon, label]) => (
          <a
            key={label}
            style={{
              display: 'flex',
              gap: 10,
              alignItems: 'center',
              padding: '11px 12px',
              borderRadius: 10,
              color: label === 'Privacy report' ? 'var(--text)' : 'var(--muted)',
              background: label === 'Privacy report' ? 'var(--card2)' : 'transparent',
              fontWeight: 600,
              fontSize: 14,
            }}
          >
            <Icon name={icon} size={18} />
            {label}
          </a>
        ))}
      </aside>
      <main style={{ flex: 1, padding: '32px 36px', display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div className="between">
          <div>
            <h1 className="h1" style={{ fontSize: 28 }}>
              Privacy report — who sees what
            </h1>
            <p className="sub" style={{ marginTop: 6 }}>
              Generated live from this wallet's own traffic and connections
            </p>
          </div>
          <div className="row">
            <button className="btn ghost" style={{ width: 'auto', padding: '0 18px' }} disabled>
              Export report
            </button>
            <button className="btn" style={{ width: 'auto', padding: '0 18px' }} disabled>
              Run IP check
            </button>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 16 }}>
          {['Dapps connected', 'Requests via mixnet', 'Bypass attempts blocked', 'Risky signatures blocked'].map(
            (label) => (
              <div className="card" key={label}>
                <div className="t2">{label}</div>
                <div className="big" style={{ fontSize: 30 }}>
                  —
                </div>
              </div>
            ),
          )}
        </div>
        <div className="card">
          <p className="sub">No wallet yet. Create one from the Masque popup, then this report fills from real traffic.</p>
        </div>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Options />
  </StrictMode>,
);
