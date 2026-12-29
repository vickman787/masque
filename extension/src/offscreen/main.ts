/**
 * Offscreen document: hosts Nym mixFetch (WASM + blob worker).
 * Proven Dec 29 in a throwaway extension: the blob worker runs under
 * MV3 extension_pages CSP here; the sandboxed-iframe variant fails on
 * IndexedDB. One tunnel, one shared exit IP for all strangers (spike V10).
 */
type TunnelState = 'down' | 'starting' | 'up' | 'error';

let state: TunnelState = 'down';
let lastError = '';
let mixFetchFn: typeof fetch | null = null;
let starting: Promise<void> | null = null;

async function ensureTunnel(): Promise<void> {
  if (state === 'up' && mixFetchFn) return;
  if (starting) return starting;
  state = 'starting';
  starting = (async () => {
    try {
      const { createMixFetch } = await import('@nymproject/mix-fetch');
      mixFetchFn = (await createMixFetch()) as typeof fetch;
      state = 'up';
      lastError = '';
    } catch (e) {
      state = 'error';
      lastError = e instanceof Error ? e.message : String(e);
      mixFetchFn = null;
      throw e;
    } finally {
      starting = null;
    }
  })();
  return starting;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'masque:mix:status') {
    sendResponse({ state, lastError });
    return false;
  }
  if (msg?.type === 'masque:mix:start') {
    ensureTunnel()
      .then(() => sendResponse({ state }))
      .catch(() => sendResponse({ state, lastError }));
    return true;
  }
  if (msg?.type === 'masque:mix:fetch') {
    (async () => {
      const started = Date.now();
      try {
        await ensureTunnel();
        const res = await mixFetchFn!(String(msg.url), {
          method: msg.method ?? 'GET',
          headers: msg.headers ?? {},
          body: msg.body ?? undefined,
        });
        let text: string;
        if (msg.binary) {
          const buf = new Uint8Array(await res.arrayBuffer());
          let bin = '';
          for (let i = 0; i < buf.length; i += 0x8000) {
            bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
          }
          text = btoa(bin);
        } else {
          text = await res.text();
        }
        sendResponse({ ok: true, status: res.status, text, latencyMs: Date.now() - started });
      } catch (e) {
        sendResponse({
          ok: false,
          error: e instanceof Error ? e.message : String(e),
          latencyMs: Date.now() - started,
          state,
        });
      }
    })();
    return true;
  }
  return false;
});

// Warm the tunnel when the offscreen document is created.
void ensureTunnel().catch(() => undefined);
