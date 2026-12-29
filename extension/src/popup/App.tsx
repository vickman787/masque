import { Icon, Mark } from '../lib/icons';

/**
 * Tier 0 shell: p01 Welcome, exactly as designed.
 * Tier 1 wires Create / Import to the keyring. Buttons are disabled
 * rather than pretending to work.
 */
export function App() {
  return (
    <div className="phone">
      <div className="body" style={{ padding: '28px 24px', gap: 18, alignItems: 'center', textAlign: 'center' }}>
        <div
          style={{
            marginTop: 40,
            width: 92,
            height: 92,
            borderRadius: 24,
            background: 'var(--grad)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 18px 50px rgba(91,46,255,.45)',
          }}
        >
          <Mark size={62} fill="#fff" />
        </div>
        <div style={{ fontSize: 30, fontWeight: 800, letterSpacing: -1 }}>Masque</div>
        <p className="sub" style={{ fontSize: 15, maxWidth: 280 }}>
          Every dapp meets a stranger. Your real wallet stays hidden, and every signature is checked.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%', marginTop: 10, textAlign: 'left' }}>
          <div className="row" style={{ fontSize: 13.5 }}>
            <span className="pill v" style={{ padding: 6 }}>
              <Icon name="mask" size={14} />
            </span>
            A new address for every dapp
          </div>
          <div className="row" style={{ fontSize: 13.5 }}>
            <span className="pill v" style={{ padding: 6 }}>
              <Icon name="shield" size={14} />
            </span>
            Drainer signatures blocked
          </div>
          <div className="row" style={{ fontSize: 13.5 }}>
            <span className="pill v" style={{ padding: 6 }}>
              <Icon name="globe" size={14} />
            </span>
            Your IP hidden by the Nym mixnet
          </div>
        </div>
        <div style={{ marginTop: 'auto', width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button className="btn" disabled>
            Create a new wallet
          </button>
          <button className="btn ghost" disabled>
            I already have a wallet
          </button>
        </div>
      </div>
    </div>
  );
}
