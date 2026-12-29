import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '../lib/theme.css';
import { guardGlobalWebSocket } from '../lib/wsGuard';

guardGlobalWebSocket(() => undefined);
import { Icon, Mark } from '../lib/icons';

interface MixStatus {
  tunnelState: string;
  mixnetEnabled: boolean;
  routeSummary: { total: number; mixnet: number; direct: number; blocked: number; medianLatencyMs: number | null };
  entries: { at: number; host: string; route: string; latencyMs: number; ok: boolean; kind: string }[];
}
interface WalletState {
  strangers: { origin: string; index: number; address: string; connected: boolean }[];
  blockedCount: number;
}

async function send<T>(msg: Record<string, unknown>): Promise<T> {
  const resp = (await chrome.runtime.sendMessage(msg)) as T & { error?: string };
  if (resp && typeof resp === 'object' && 'error' in resp && resp.error) throw new Error(resp.error);
  return resp;
}

function download(name: string, text: string, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** d01: privacy report generated live from this wallet's own traffic. */
function Options() {
  const [status, setStatus] = useState<MixStatus | null>(null);
  const [wallet, setWallet] = useState<WalletState | null>(null);
  const [exitIp, setExitIp] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    try {
      setStatus(await send<MixStatus>({ type: 'masque:mixStatus' }));
      setWallet(await send<WalletState>({ type: 'masque:state' }));
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const exportReport = async () => {
    const { buildRoutingReport } = await import('../lib/report');
    const { json, markdown } = buildRoutingReport(
      (status?.entries ?? []) as never,
      { exitIp: exitIp || null, generatedAt: new Date().toISOString() },
    );
    download('ROUTING-REPORT.md', markdown, 'text/markdown');
    download('routing-report.json', JSON.stringify(json, null, 2), 'application/json');
  };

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
            <button className="btn ghost" style={{ width: 'auto', padding: '0 18px' }} onClick={() => void exportReport()}>
              Export report
            </button>
            <button className="btn" style={{ width: 'auto', padding: '0 18px' }} onClick={() => void (async () => {
              try {
                const r = await send<{ ip: string }>({ type: 'masque:ipCheck' });
                setExitIp(r.ip);
                await refresh();
              } catch (e) { setNotice(e instanceof Error ? e.message : String(e)); }
            })()}>
              Run IP check
            </button>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 16 }}>
          {([
            ['Dapps connected', wallet ? String(wallet.strangers.filter((x) => x.connected).length) : '—'],
            ['Requests via mixnet', status ? String(status.routeSummary.mixnet) : '—'],
            ['Bypass attempts blocked', status ? String(status.routeSummary.blocked) : '—'],
            ['Risky signatures blocked', wallet ? String(wallet.blockedCount) : '—'],
          ] as const).map(([label, value]) => (
            <div className="card" key={label}>
              <div className="t2">{label}</div>
              <div className="big" style={{ fontSize: 30 }}>{value}</div>
            </div>
          ))}
        </div>
        <div className="card">
          <div className="kv"><span>Mixnet</span><span>{status ? (status.mixnetEnabled ? 'On' : 'Off') : '—'}</span></div>
          <div className="kv"><span>Tunnel</span><span>{status?.tunnelState ?? '—'}</span></div>
          <div className="kv"><span>Exit IP (through tunnel)</span><span className="mono">{exitIp || '—'}</span></div>
          <div className="kv"><span>Direct requests</span><span>{status ? status.routeSummary.direct : '—'}</span></div>
          <div className="kv"><span>Median mixnet latency</span><span>{status?.routeSummary.medianLatencyMs != null ? `${status.routeSummary.medianLatencyMs} ms` : '—'}</span></div>
          <p className="sub" style={{ marginTop: 10 }}>
            One tunnel, one shared exit IP for every stranger. If the tunnel is down, requests are
            blocked, never sent direct; the extension CSP allows direct connections only to the Nym
            validator, the gateway websocket, and the IP check host.
          </p>
          {notice && <p className="sub" style={{ color: 'var(--amber)' }}>{notice}</p>}
        </div>
        <div className="card">
          <div className="t2" style={{ marginBottom: 8 }}>Recent requests</div>
          {(status?.entries ?? []).length === 0 && <p className="sub">No requests yet this session.</p>}
          {(status?.entries ?? []).slice(-20).reverse().map((e, i) => (
            <div className="kv" key={i}>
              <span className="mono">{e.kind} · {e.host}</span>
              <span>{e.route} · {e.ok ? 'ok' : 'failed'}{e.route !== 'blocked' ? ` · ${e.latencyMs} ms` : ''}</span>
            </div>
          ))}
        </div>
        <div className="card">
          <div className="t2" style={{ marginBottom: 8 }}>Who sees what</div>
          {(wallet?.strangers ?? []).length === 0 && <p className="sub">No strangers yet. Enable Masque on a dapp to create one.</p>}
          {(wallet?.strangers ?? []).map((x) => (
            <div className="kv" key={x.origin}>
              <span>{x.origin}</span>
              <span className="mono">Stranger #{x.index + 1} {x.address.slice(0, 6)}…{x.address.slice(-4)} · main hidden · IP hidden</span>
            </div>
          ))}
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
