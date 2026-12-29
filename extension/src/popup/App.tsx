import { useCallback, useEffect, useState } from 'react';
import { Icon, Mark, type IconName } from '../lib/icons';

interface StrangerView {
  origin: string;
  index: number;
  address: string;
  fundedVia: string;
  maxLossUsd: number | null;
  connected: boolean;
}
interface ApprovalView { origin: string; strangerIndex: number; token: string; spender: string; amount: string; txHash: string }
interface WalletState {
  hasWallet: boolean;
  unlocked: boolean;
  mainAddress: string | null;
  chainId: number;
  strangers: StrangerView[];
  blockedCount: number;
  approvals: ApprovalView[];
  passkey: boolean;
  mixnetEnabled: boolean;
  tunnelState: string;
  tunnelError: string;
  routeSummary: { total: number; mixnet: number; direct: number; blocked: number; medianLatencyMs: number | null };
}
interface PendingView {
  id: string;
  kind: 'connect' | 'sign';
  origin: string;
  method: string;
  assessment: { verdict: string; title: string; reasons: string[]; exactRewrite?: { amount: string }; decoded?: { message?: string } } | null;
  stranger: StrangerView | null;
}

async function send<T>(msg: Record<string, unknown>): Promise<T> {
  const resp = (await chrome.runtime.sendMessage(msg)) as T & { error?: string };
  if (resp && typeof resp === 'object' && 'error' in resp && resp.error) throw new Error(resp.error);
  return resp;
}

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const host = (origin: string) => {
  try { return new URL(origin).hostname; } catch { return origin; }
};

// WebAuthn PRF: derive the vault key from a passkey. Best-effort — if the
// browser/authenticator does not support PRF, password unlock is the path.
async function passkeyPrf(create: boolean): Promise<{ key: number[]; credentialId: string }> {
  const salt = new TextEncoder().encode('masque-prf-v1');
  if (create) {
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rp: { name: 'Masque' },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'masque', displayName: 'Masque wallet' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { residentKey: 'preferred', userVerification: 'preferred' },
        extensions: { prf: { eval: { first: salt } } } as AuthenticationExtensionsClientInputs,
      },
    })) as PublicKeyCredential | null;
    if (!cred) throw new Error('Passkey creation cancelled');
    const ext = cred.getClientExtensionResults() as { prf?: { results?: { first?: ArrayBuffer } } };
    if (!ext.prf?.results?.first) throw new Error('This passkey does not support PRF. Use a password instead.');
    return { key: [...new Uint8Array(ext.prf.results.first)], credentialId: cred.id };
  }
  const cred = (await navigator.credentials.get({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      userVerification: 'preferred',
      extensions: { prf: { eval: { first: salt } } } as AuthenticationExtensionsClientInputs,
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error('Passkey unlock cancelled');
  const ext = cred.getClientExtensionResults() as { prf?: { results?: { first?: ArrayBuffer } } };
  if (!ext.prf?.results?.first) throw new Error('This passkey does not support PRF. Use your password.');
  return { key: [...new Uint8Array(ext.prf.results.first)], credentialId: cred.id };
}

type Screen = 'welcome' | 'secure' | 'backup' | 'import' | 'unlock' | 'home' | 'strangers' | 'stranger' | 'firewall' | 'privacy' | 'send' | 'receive' | 'settings' | 'fund' | 'vault';

export function App() {
  const requestId = new URLSearchParams(window.location.search).get('request');
  const [state, setState] = useState<WalletState | null>(null);
  const [screen, setScreen] = useState<Screen>('welcome');
  const [phrase, setPhrase] = useState('');
  const [password, setPassword] = useState('');
  const [method, setMethod] = useState<'passkey' | 'password'>('password');
  const [error, setError] = useState('');
  const [balances, setBalances] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<StrangerView | null>(null);
  const [pending, setPending] = useState<PendingView | null>(null);
  const [sendTo, setSendTo] = useState('');
  const [sendAmt, setSendAmt] = useState('');
  const [notice, setNotice] = useState('');
  const [fundAmt, setFundAmt] = useState('0.01');
  const [fundNet, setFundNet] = useState<'sepolia' | 'bnb'>('sepolia');
  const [exitIp, setExitIp] = useState('');
  const [metaAddress, setMetaAddress] = useState('');
  const [scanResult, setScanResult] = useState('');
  const [vaultAmt, setVaultAmt] = useState('10');
  const [vaultHandle, setVaultHandle] = useState('');
  const [sendMode, setSendMode] = useState<'public' | 'private' | 'stealth'>('public');
  const [fundResult, setFundResult] = useState<{ stage: string; depositTx?: string; withdrawTx?: string; pendingNotes: number } | null>(null);

  const refresh = useCallback(async () => {
    const s = await send<WalletState>({ type: 'masque:state' });
    setState(s);
    if (s.unlocked) {
      try { setBalances(await send({ type: 'masque:balances' })); } catch { setBalances({}); }
    }
    return s;
  }, []);

  useEffect(() => {
    void (async () => {
      const s = await refresh();
      if (requestId && requestId !== 'unlock') {
        setPending(await send<PendingView | null>({ type: 'masque:pending', id: requestId }));
      }
      if (s.unlocked) setScreen('home');
      else if (s.hasWallet) setScreen('unlock');
      else setScreen('welcome');
    })();
  }, [refresh, requestId]);

  const act = async (fn: () => Promise<void>) => {
    setError('');
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };

  if (!state) return <div className="phone"><div className="body"><p className="sub">Loading…</p></div></div>;

  // --- Prompt mode (connect / sign) ---
  if (requestId && requestId !== 'unlock' && pending) {
    const decide = (decision: unknown) =>
      act(async () => {
        await send({ type: 'masque:decide', id: pending.id, decision });
        window.close();
      });
    if (pending.kind === 'connect' && pending.stranger) {
      return (
        <div className="phone"><div className="body" style={{ padding: 20, gap: 14 }}>
          <span className="lbl">Connection request</span>
          <h1 className="h1">{host(pending.origin)} wants to connect</h1>
          <div className="card ok">
            <div className="t1">This dapp will meet a stranger</div>
            <p className="sub">A brand-new address, never linked to your main wallet.</p>
            <div className="mono" style={{ marginTop: 8 }}>Stranger #{pending.stranger.index + 1} · {short(pending.stranger.address)}</div>
          </div>
          <p className="sub">Fund privately through Privacy Pools arrives in Tier 2. For now the stranger starts empty; top it up from Home.</p>
          {error && <p className="sub" style={{ color: 'var(--red)' }}>{error}</p>}
          <div className="btns">
            <button className="btn ghost" onClick={() => decide(false)}>Cancel</button>
            <button className="btn" onClick={() => decide(true)}>Connect as stranger</button>
          </div>
        </div></div>
      );
    }
    const a = pending.assessment;
    const blocked = a?.verdict === 'block';
    return (
      <div className="phone"><div className="body" style={{ padding: 20, gap: 14 }}>
        <span className={blocked ? 'pill r' : 'pill g'} style={{ alignSelf: 'flex-start' }}>
          {blocked ? 'Signature firewall · Blocked' : 'Review transaction · Looks safe'}
        </span>
        <h1 className="h1">{a?.title ?? pending.method}</h1>
        <p className="sub">{host(pending.origin)} · Stranger #{(pending.stranger?.index ?? 0) + 1}</p>
        <div className={`card ${blocked ? 'warn' : 'ok'}`}>
          {(a?.reasons ?? []).map((r) => <p key={r} className="sub" style={{ marginBottom: 6 }}>{r}</p>)}
          {a?.decoded?.message && <div className="mono" style={{ whiteSpace: 'pre-wrap' }}>{a.decoded.message}</div>}
        </div>
        <p className="sub">What's exposed: this stranger only. Your main wallet is never exposed.</p>
        {error && <p className="sub" style={{ color: 'var(--red)' }}>{error}</p>}
        <div className="btns">
          <button className="btn ghost" onClick={() => decide({ action: 'reject' })}>Reject</button>
          {blocked && a?.exactRewrite ? (
            <button className="btn" onClick={() => decide({ action: 'exact' })}>Allow exactly 10</button>
          ) : !blocked ? (
            <button className="btn" onClick={() => decide({ action: 'confirm' })}>Confirm</button>
          ) : null}
        </div>
      </div></div>
    );
  }

  // --- Onboarding ---
  if (screen === 'welcome') {
    return (
      <div className="phone"><div className="body" style={{ padding: '28px 24px', gap: 18, alignItems: 'center', textAlign: 'center' }}>
        <div style={{ marginTop: 40, width: 92, height: 92, borderRadius: 24, background: 'var(--grad)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 18px 50px rgba(91,46,255,.45)' }}>
          <Mark size={62} fill="#fff" />
        </div>
        <div style={{ fontSize: 30, fontWeight: 800, letterSpacing: -1 }}>Masque</div>
        <p className="sub" style={{ fontSize: 15, maxWidth: 280 }}>Every dapp meets a stranger. Your real wallet stays hidden, and every signature is checked.</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%', marginTop: 10, textAlign: 'left' }}>
          {([['mask', 'A new address for every dapp'], ['shield', 'Drainer signatures blocked'], ['globe', 'Your IP hidden by the Nym mixnet']] as [IconName, string][]).map(([icon, text]) => (
            <div className="row" style={{ fontSize: 13.5 }} key={text}>
              <span className="pill v" style={{ padding: 6 }}><Icon name={icon} size={14} /></span>{text}
            </div>
          ))}
        </div>
        <div style={{ marginTop: 'auto', width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button className="btn" onClick={() => act(async () => {
            const { phrase: p } = await send<{ phrase: string }>({ type: 'masque:create' });
            setPhrase(p);
            setScreen('secure');
          })}>Create a new wallet</button>
          <button className="btn ghost" onClick={() => setScreen('import')}>I already have a wallet</button>
        </div>
      </div></div>
    );
  }

  if (screen === 'secure' || screen === 'import') {
    return (
      <div className="phone"><div className="body" style={{ padding: 20, gap: 14 }}>
        <span className="lbl">{screen === 'import' ? 'Import wallet' : 'Secure your wallet · Step 2 of 3'}</span>
        <h1 className="h1">Choose how you unlock Masque</h1>
        <p className="sub">Your keys never leave this device.</p>
        {screen === 'import' && (
          <textarea className="field" style={{ height: 90, padding: 12 }} placeholder="12-word recovery phrase"
            value={phrase} onChange={(e) => setPhrase(e.target.value)} />
        )}
        <button className="card" style={{ textAlign: 'left', borderColor: method === 'passkey' ? 'var(--violet)' : undefined }} onClick={() => setMethod('passkey')}>
          <div className="between"><span className="t1">Passkey</span><span className="pill v">Recommended</span></div>
          <p className="sub">Face ID, fingerprint or device PIN. No seed phrase to steal.</p>
        </button>
        <button className="card" style={{ textAlign: 'left', borderColor: method === 'password' ? 'var(--violet)' : undefined }} onClick={() => setMethod('password')}>
          <div className="t1">Password + recovery phrase</div>
          <p className="sub">Classic setup. Write the 12 words on paper and keep them offline.</p>
        </button>
        {method === 'password' && (
          <input className="field" type="password" placeholder="Password (8+ characters)" value={password}
            onChange={(e) => setPassword(e.target.value)} />
        )}
        <p className="sub">Masque never asks for your recovery phrase on a website. If a page asks, it is a scam.</p>
        {error && <p className="sub" style={{ color: 'var(--red)' }}>{error}</p>}
        <div className="btns">
          <button className="btn" onClick={() => act(async () => {
            if (method === 'passkey') {
              const { key, credentialId } = await passkeyPrf(true);
              await send({ type: 'masque:saveWallet', phrase, prfKey: key, credentialId });
            } else {
              if (password.length < 8) throw new Error('Password must be at least 8 characters');
              await send({ type: 'masque:saveWallet', phrase, password });
            }
            if (screen === 'import') { await refresh(); setScreen('home'); }
            else setScreen('backup');
          })}>Continue{method === 'passkey' ? ' with passkey' : ''}</button>
        </div>
      </div></div>
    );
  }

  if (screen === 'backup') {
    return (
      <div className="phone"><div className="body" style={{ padding: 20, gap: 14 }}>
        <span className="lbl">Back up · Step 3 of 3</span>
        <h1 className="h1">Write these 12 words on paper</h1>
        <p className="sub">This phrase restores your main wallet and every stranger. Anyone with it owns the funds. Never type it into a website.</p>
        <div className="card" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
          {phrase.split(' ').map((w, i) => (
            <div key={i} className="mono"><span style={{ color: 'var(--dim)' }}>{i + 1}.</span> {w}</div>
          ))}
        </div>
        <div className="btns">
          <button className="btn" onClick={() => act(async () => { setPhrase(''); await refresh(); setScreen('home'); })}>
            I wrote it down
          </button>
        </div>
      </div></div>
    );
  }

  if (screen === 'unlock' || !state.unlocked) {
    return (
      <div className="phone"><div className="body" style={{ padding: 20, gap: 14 }}>
        <div style={{ marginTop: 60, display: 'flex', justifyContent: 'center' }}>
          <div style={{ width: 72, height: 72, borderRadius: 20, background: 'var(--grad)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Mark size={48} fill="#fff" />
          </div>
        </div>
        <h1 className="h1" style={{ textAlign: 'center' }}>Welcome back</h1>
        <input className="field" type="password" placeholder="Password" value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') void act(async () => { await send({ type: 'masque:unlock', password }); await refresh(); setScreen('home'); }); }} />
        {error && <p className="sub" style={{ color: 'var(--red)' }}>{error}</p>}
        <button className="btn" onClick={() => act(async () => { await send({ type: 'masque:unlock', password }); setPassword(''); await refresh(); setScreen('home'); })}>Unlock</button>
        {state.passkey && (
          <button className="btn ghost" onClick={() => act(async () => {
            const { key } = await passkeyPrf(false);
            await send({ type: 'masque:unlock', prfKey: key });
            await refresh(); setScreen('home');
          })}>Unlock with passkey</button>
        )}
      </div></div>
    );
  }

  // --- Main shell ---
  const total = Object.values(balances).reduce((a, b) => a + (parseFloat(b) || 0), 0);
  const nav: [Screen, IconName, string][] = [
    ['home', 'home', 'Home'], ['strangers', 'mask', 'Strangers'], ['firewall', 'shield', 'Firewall'], ['privacy', 'eye', 'Privacy'],
  ];

  return (
    <div className="phone">
      <div className="top">
        <Mark size={24} />
        <span className="brand">Masque</span>
        <span className="sp" />
        <span className="pill">{state.chainId === 97 ? 'BSC testnet' : 'BNB Chain'}</span>
        <button aria-label="Settings" style={{ background: 'none', border: 0, color: 'var(--muted)' }} onClick={() => setScreen('settings')}>
          <Icon name="gear" size={20} />
        </button>
      </div>
      <div className="body">
        {notice && <div className="card ok"><p className="sub">{notice}</p></div>}
        {error && <p className="sub" style={{ color: 'var(--red)' }}>{error}</p>}

        {screen === 'home' && (
          <>
            <span className="lbl">Total across main + strangers</span>
            <div className="big">{Object.keys(balances).length ? `${total.toFixed(4)} BNB` : '—'}</div>
            <p className="sub">Main wallet hidden from every dapp · {state.mainAddress ? short(state.mainAddress) : '—'}</p>
            <div className="row">
              <button className="btn" onClick={() => setScreen('send')}>Send</button>
              <button className="btn ghost" onClick={() => setScreen('receive')}>Receive</button>
            </div>
            <button className="btn ghost" onClick={() => act(async () => {
              const r = await send<{ url?: string }>({ type: 'masque:enableHere' });
              setNotice(`Masque is now visible on ${r.url ? host(r.url) : 'this site'}. Reload the page if the dapp does not see it.`);
            })}>Use Masque on this site</button>
            <button className="btn ghost" onClick={() => setScreen('vault')}>Confidential vault (Zama)</button>
            <p className="sub">Hidden from websites until you enable it here, so sites cannot fingerprint your wallet.</p>
            <div className="between"><span className="h2">Your strangers</span>
              <button style={{ background: 'none', border: 0, color: 'var(--vtext)', fontWeight: 700 }} onClick={() => setScreen('strangers')}>See all</button></div>
            {state.strangers.length === 0 && <p className="sub">No strangers yet. Enable Masque on a dapp and connect; it will meet a stranger.</p>}
            {state.strangers.length > 0 && (<div className="card list">
              {state.strangers.slice(0, 3).map((s) => (
                <div className="it" key={s.origin}>
                  <div className="av" style={{ background: 'var(--card2)', color: 'var(--vtext)' }}>{host(s.origin).slice(0, 2).toUpperCase()}</div>
                  <div className="grow">
                    <div className="t1">{host(s.origin)}</div>
                    <div className="t2">Stranger #{s.index + 1} · {short(s.address)}</div>
                  </div>
                  <div className="amt">{balances[s.address] ? `${parseFloat(balances[s.address] ?? '0').toFixed(4)} BNB` : '—'}</div>
                </div>
              ))}
            </div>)}
          </>
        )}

        {screen === 'strangers' && (
          <>
            <h1 className="h1">Strangers</h1>
            {state.strangers.length === 0 && <p className="sub">No strangers yet.</p>}
            <div className="card list">
              {state.strangers.map((s) => (
                <button className="it" key={s.origin} style={{ width: '100%', background: 'none', border: 0, color: 'inherit', textAlign: 'left' }}
                  onClick={() => { setSelected(s); setScreen('stranger'); }}>
                  <div className="av" style={{ background: 'var(--card2)', color: 'var(--vtext)' }}>{host(s.origin).slice(0, 2).toUpperCase()}</div>
                  <div className="grow">
                    <div className="t1">{host(s.origin)}</div>
                    <div className="t2">Stranger #{s.index + 1} · {s.connected ? 'Connected' : 'Disconnected'}</div>
                  </div>
                  <div className="amt">{balances[s.address] ? `${parseFloat(balances[s.address] ?? '0').toFixed(4)} BNB` : '—'}</div>
                </button>
              ))}
            </div>
          </>
        )}

        {screen === 'stranger' && selected && (
          <>
            <button style={{ background: 'none', border: 0, color: 'var(--muted)', textAlign: 'left', padding: 0 }} onClick={() => setScreen('strangers')}>← Strangers</button>
            <h1 className="h1">Stranger #{selected.index + 1}</h1>
            <p className="sub">{host(selected.origin)} · <span className="mono">{short(selected.address)}</span> · {selected.connected ? 'Connected' : 'Disconnected'}</p>
            <div className="big">{balances[selected.address] ? `${parseFloat(balances[selected.address] ?? '0').toFixed(4)} BNB` : '—'}</div>
            <div className="card">
              <div className="kv"><span>Sees your main wallet</span><span>No</span></div>
              <div className="kv"><span>Sees your other strangers</span><span>No</span></div>
              <div className="kv"><span>Sees your IP</span><span>Shared mixnet exit</span></div>
              <div className="kv"><span>Funded</span><span>{selected.fundedVia === 'none' ? 'Not funded yet' : selected.fundedVia}</span></div>
              <div className="kv"><span>Max loss if this dapp turns bad</span><span>{balances[selected.address] ? `${parseFloat(balances[selected.address] ?? '0').toFixed(4)} BNB` : '—'}</span></div>
            </div>
            <p className="sub">Max loss is the funding cap: this stranger only ever holds what you put in. It is not a smart-contract limit.</p>
            <button className="btn" onClick={() => setScreen('fund')}>Top up privately</button>
            <button className="btn ghost" onClick={() => act(async () => {
              await send({ type: 'masque:disconnect', origin: selected.origin });
              await refresh(); setScreen('strangers');
            })}>Disconnect</button>
          </>
        )}

        {screen === 'firewall' && (
          <>
            <h1 className="h1">Firewall</h1>
            <div className="row">
              <div className="card grow"><div className="lbl">Blocked</div><div className="big">{state.blockedCount}</div></div>
              <div className="card grow"><div className="lbl">Lost to drainers</div><div className="big">$0</div></div>
            </div>
            <div className="card">
              {['Block unlimited approvals', 'Block blind signing (eth_sign)', 'Block account delegation (7702)', 'Block unknown networks'].map((r) => (
                <div className="between" key={r} style={{ padding: '8px 0' }}><span className="t1">{r}</span><span className="pill g">On</span></div>
              ))}
            </div>
            <h2 className="h2">Open approvals</h2>
            {state.approvals.length === 0 && <p className="sub">None. Exact approvals you confirm will appear here with Revoke.</p>}
            <div className="card list">
              {state.approvals.map((a, i) => (
                <div className="it" key={a.txHash + i}>
                  <div className="grow">
                    <div className="t1 mono">{short(a.token)} → {short(a.spender)}</div>
                    <div className="t2">{host(a.origin)} · Stranger #{a.strangerIndex + 1} · {a.amount} base units</div>
                  </div>
                  <button className="pill r" style={{ border: 0 }} onClick={() => act(async () => {
                    await send({ type: 'masque:revoke', index: i });
                    setNotice('Revoke sent.');
                    await refresh();
                  })}>Revoke</button>
                </div>
              ))}
            </div>
          </>
        )}

        {screen === 'privacy' && (
          <>
            <h1 className="h1">Privacy</h1>
            <p className="sub">Wallet traffic routes through the Nym mixnet. One tunnel, one shared exit IP for every stranger — dapps see the exit, never your IP. If the tunnel is down, requests are blocked, never sent direct.</p>
            <div className="card">
              <div className="kv"><span>Mixnet</span><span>{state.mixnetEnabled ? 'On' : 'Off'}</span></div>
              <div className="kv"><span>Tunnel</span><span>{state.tunnelState}</span></div>
              <div className="kv"><span>Exit IP</span><span className="mono">{exitIp || '—'}</span></div>
              <div className="kv"><span>Requests via mixnet</span><span>{state.routeSummary.mixnet}</span></div>
              <div className="kv"><span>Blocked (fail-closed)</span><span>{state.routeSummary.blocked}</span></div>
              <div className="kv"><span>Direct requests</span><span>{state.routeSummary.direct}</span></div>
              <div className="kv"><span>Median mixnet latency</span><span>{state.routeSummary.medianLatencyMs != null ? `${state.routeSummary.medianLatencyMs} ms` : '—'}</span></div>
              <div className="kv"><span>Stranger per dapp</span><span>On</span></div>
              <div className="kv"><span>Hidden until enabled</span><span>On</span></div>
            </div>
            {state.tunnelError && <p className="sub" style={{ color: 'var(--amber)' }}>{state.tunnelError}</p>}
            <button className="btn" onClick={() => act(async () => {
              const r = await send<{ ip: string }>({ type: 'masque:ipCheck' });
              setExitIp(r.ip);
              await refresh();
            })}>Check exit IP</button>
            <button className="btn ghost" onClick={() => act(async () => {
              await send({ type: 'masque:setMixnet', enabled: !state.mixnetEnabled });
              await refresh();
            })}>{state.mixnetEnabled ? 'Turn mixnet off (requests blocked by CSP)' : 'Turn mixnet on'}</button>
          </>
        )}

        {screen === 'send' && (
          <>
            <h1 className="h1">Send</h1>
            <div className="seg">
              <button className={sendMode === 'public' ? 'on' : ''} onClick={() => setSendMode('public')}>Public</button>
              <button className={sendMode === 'private' ? 'on' : ''} onClick={() => setSendMode('private')}>Private</button>
              <button className={sendMode === 'stealth' ? 'on' : ''} onClick={() => setSendMode('stealth')}>Stealth</button>
            </div>
            {sendMode === 'stealth' ? (
              <>
                <p className="sub">Pay a stealth meta-address: the recipient gets a fresh one-time address only they can find and spend from. Announced on the canonical ERC-5564 announcer.</p>
                <input className="field mono" placeholder="st:bnb:0x…" value={sendTo} onChange={(e) => setSendTo(e.target.value)} />
                <input className="field" placeholder="Amount (BNB)" value={sendAmt} onChange={(e) => setSendAmt(e.target.value)} />
                <button className="btn" onClick={() => act(async () => {
                  const r = await send<{ stealthAddress: string; explorer: string }>({ type: 'masque:sendStealth', metaAddress: sendTo, amountBnb: sendAmt });
                  setNotice(`Paid stealth address ${r.stealthAddress}. ${r.explorer}`);
                  await refresh();
                })}>Send stealth payment</button>
              </>
            ) : sendMode === 'public' ? (
              <>
                <p className="sub">Public send from your main wallet. The recipient sees your main address.</p>
                <input className="field mono" placeholder="Recipient 0x…" value={sendTo} onChange={(e) => setSendTo(e.target.value)} />
                <input className="field" placeholder="Amount (BNB)" value={sendAmt} onChange={(e) => setSendAmt(e.target.value)} />
                <button className="btn" onClick={() => act(async () => {
                  const r = await send<{ hash: string; explorer: string }>({ type: 'masque:sendPublic', to: sendTo, amountBnb: sendAmt });
                  setNotice(`Sent. ${r.explorer}`);
                  await refresh();
                })}>Review send</button>
              </>
            ) : (
              <>
                <p className="sub">Private send through Privacy Pools v2: deposit, ASP approval (often within an hour, up to 7 days), relayed withdrawal to the recipient. No on-chain link to your main wallet.</p>
                <div className="seg" style={{ gridTemplateColumns: '1fr 1fr' }}>
                  <button className={fundNet === 'sepolia' ? 'on' : ''} onClick={() => setFundNet('sepolia')}>Sepolia dev</button>
                  <button className={fundNet === 'bnb' ? 'on' : ''} onClick={() => setFundNet('bnb')}>BNB mainnet</button>
                </div>
                <input className="field mono" placeholder="Recipient 0x…" value={sendTo} onChange={(e) => setSendTo(e.target.value)} />
                <input className="field" placeholder={fundNet === 'bnb' ? 'Amount (BNB, min 0.02)' : 'Amount (Sepolia ETH)'} value={sendAmt} onChange={(e) => setSendAmt(e.target.value)} />
                {fundNet === 'bnb' && <p className="sub" style={{ color: 'var(--amber)' }}>Mainnet: spends real BNB plus keystore gas if first time. Exact amount: {sendAmt} BNB.</p>}
                <button className="btn" onClick={() => act(async () => {
                  const r = await send<{ stage: string; pendingNotes: number }>({
                    type: 'masque:fundPrivate', recipient: sendTo, amount: sendAmt,
                    network: fundNet, confirmMainnet: fundNet === 'bnb',
                  });
                  setNotice(r.stage === 'ready' ? 'Private send relayed.' : `Deposited. ${r.pendingNotes} note(s) waiting for ASP approval; reopen to complete.`);
                  await refresh();
                })}>Send privately</button>
              </>
            )}
          </>
        )}

        {screen === 'receive' && (
          <>
            <h1 className="h1">Receive</h1>
            <p className="sub">Share your stealth meta-address. Every payer gets a fresh one-time address; nobody can link payments to you or each other.</p>
            <div className="card mono" style={{ wordBreak: 'break-all', fontSize: 12 }}>{metaAddress || '—'}</div>
            <button className="btn" onClick={() => act(async () => {
              const r = await send<{ metaAddress: string }>({ type: 'masque:stealthMeta' });
              setMetaAddress(r.metaAddress);
            })}>Show my stealth meta-address</button>
            <button className="btn ghost" onClick={() => act(async () => {
              const r = await send<{ scanned: number; found: { stealthAddress: string }[] }>({ type: 'masque:scanStealth', blocks: 5000 });
              setScanResult(`Scanned ${r.scanned} announcements. Found ${r.found.length} payment(s)${r.found.length ? `: ${r.found.map((f) => f.stealthAddress).join(', ')}` : ''}.`);
            })}>Scan for stealth payments</button>
            {scanResult && <p className="sub">{scanResult}</p>}
            <p className="sub">Main wallet address (dapps never see this; share only with people you trust):</p>
            <div className="card mono" style={{ wordBreak: 'break-all' }}>{state.mainAddress ?? '—'}</div>
          </>
        )}

        {screen === 'vault' && (
          <>
            <button style={{ background: 'none', border: 0, color: 'var(--muted)', textAlign: 'left', padding: 0 }} onClick={() => setScreen('home')}>← Home</button>
            <h1 className="h1">Confidential vault</h1>
            <p className="sub">Shield USDCMock into cUSDCMock on BSC testnet with Zama FHE. Your balance becomes an encrypted handle on-chain; amounts and balances stay private, addresses and timing do not.</p>
            <div className="card">
              <div className="kv"><span>Network</span><span>BSC testnet</span></div>
              <div className="kv"><span>Confidential token</span><span className="mono">cUSDCMock</span></div>
              <div className="kv"><span>Encrypted balance handle</span><span className="mono">{vaultHandle ? `${vaultHandle.slice(0, 10)}…` : '—'}</span></div>
            </div>
            <input className="field" placeholder="Amount (USDCMock)" value={vaultAmt} onChange={(e) => setVaultAmt(e.target.value)} />
            <button className="btn" onClick={() => act(async () => {
              const r = await send<{ txHash?: string }>({ type: 'masque:zamaShield', amount: vaultAmt });
              setNotice(`Shielded ${vaultAmt} USDCMock into the vault.${r.txHash ? ` Tx ${r.txHash}` : ''}`);
            })}>Shield into vault</button>
            <button className="btn ghost" onClick={() => act(async () => {
              const r = await send<{ encryptedHandle: string }>({ type: 'masque:zamaBalance' });
              setVaultHandle(r.encryptedHandle);
            })}>Read encrypted balance</button>
          </>
        )}

        {screen === 'fund' && selected && (
          <>
            <button style={{ background: 'none', border: 0, color: 'var(--muted)', textAlign: 'left', padding: 0 }} onClick={() => setScreen('stranger')}>← Stranger #{selected.index + 1}</button>
            <h1 className="h1">Fund Stranger #{selected.index + 1}</h1>
            <p className="sub">Privacy Pools v2. Deposit from main, ASP approval, then a relayed withdrawal with a zero-knowledge proof. The relayer pays gas; no on-chain link to your main wallet.</p>
            <div className="seg" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <button className={fundNet === 'sepolia' ? 'on' : ''} onClick={() => setFundNet('sepolia')}>Sepolia dev</button>
              <button className={fundNet === 'bnb' ? 'on' : ''} onClick={() => setFundNet('bnb')}>BNB mainnet</button>
            </div>
            <input className="field" placeholder={fundNet === 'bnb' ? 'Amount (BNB, min 0.02)' : 'Amount (Sepolia ETH)'} value={fundAmt} onChange={(e) => setFundAmt(e.target.value)} />
            {fundNet === 'bnb' && <p className="sub" style={{ color: 'var(--amber)' }}>Mainnet: this spends real BNB plus keystore registration gas if first time. Exact amount: {fundAmt} BNB.</p>}
            <div className="steps">
              {['Deposited to the pool', 'Deposit approved', 'Relayed withdrawal (ZK proof)', 'Ready to use'].map((label, i) => {
                const stageIdx = fundResult ? ['deposited', 'approved', 'relayed', 'ready'].indexOf(fundResult.stage) : -1;
                const cls = fundResult?.stage === 'ready' || i <= stageIdx ? 'done' : i === stageIdx + 1 ? 'now' : 'todo';
                return (
                  <div className={`st ${cls}`} key={label}>
                    <span className="n">{cls === 'done' ? '✓' : i + 1}</span>
                    <div><div className="t1">{label}</div>
                    {i === 1 && <div className="t2">Screened by 0xbow's association set. Often within an hour, up to 7 days.</div>}
                    {i === 2 && <div className="t2">Relayer pays the gas, so the stranger never needs a visible top-up.</div>}</div>
                  </div>
                );
              })}
            </div>
            {fundResult && <p className="sub">Stage: {fundResult.stage}{fundResult.pendingNotes ? ` · ${fundResult.pendingNotes} note(s) waiting for ASP approval` : ''}{fundResult.depositTx ? ` · deposit ${fundResult.depositTx.slice(0, 10)}…` : ''}</p>}
            <button className="btn" onClick={() => act(async () => {
              const r = await send<{ stage: string; depositTx?: string; withdrawTx?: string; pendingNotes: number }>({
                type: 'masque:fundPrivate', recipient: selected.address, amount: fundAmt,
                network: fundNet, confirmMainnet: fundNet === 'bnb',
              });
              setFundResult(r);
              await refresh();
            })}>Fund privately</button>
          </>
        )}

        {screen === 'settings' && (
          <>
            <h1 className="h1">Settings</h1>
            <div className="card">
              <div className="between" style={{ padding: '8px 0' }}><span className="t1">Network</span>
                <span className="row">
                  <button className={state.chainId === 97 ? 'pill v' : 'pill'} style={{ border: 0 }} onClick={() => act(async () => { await send({ type: 'masque:setChain', chainId: 97 }); await refresh(); })}>Testnet</button>
                  <button className={state.chainId === 56 ? 'pill v' : 'pill'} style={{ border: 0 }} onClick={() => act(async () => { await send({ type: 'masque:setChain', chainId: 56 }); await refresh(); })}>Mainnet</button>
                </span></div>
              <div className="between" style={{ padding: '8px 0' }}><span className="t1">Hide from websites</span><span className="pill g">On</span></div>
              <div className="between" style={{ padding: '8px 0' }}><span className="t1">Session length</span><span className="pill">24 h</span></div>
            </div>
            <button className="btn ghost" onClick={() => act(async () => { await send({ type: 'masque:lock' }); await refresh(); setScreen('unlock'); })}>Lock wallet</button>
          </>
        )}
      </div>
      <div className="nav">
        {nav.map(([s, icon, label]) => (
          <button key={s} className={screen === s || (s === 'strangers' && screen === 'stranger') ? 'on' : ''} onClick={() => setScreen(s)}>
            <Icon name={icon} size={20} />{label}
          </button>
        ))}
      </div>
    </div>
  );
}
