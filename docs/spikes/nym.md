# Spike V9/V10 — Nym mixFetch in an MV3 offscreen document, route per stranger

Date checked: **2026-12-29** (Lagos). Scope: official Nym docs, Chrome
extension docs, and local inspection of the npm tarballs
`@nymproject/mix-fetch@3.1.2` and `@nymproject/mix-tunnel@0.3.7` in `/tmp`.
No product code written, nothing installed into the repo, no live tunnel run.
The empirical offscreen test in PLAN.md V9 still has to happen in Tier 0;
this file says what the docs and package source already settle.

Verdict labels: **CONFIRMED** (docs/source agree), **NOT FOUND** (no official
statement found), **CONTRADICTS BRIEF** (brief assumption is wrong as stated).

---

## 0. Headline verdicts

- **V9 (offscreen hosting): PLAUSIBLE, WITH ONE LIKELY BLOCKER TO TEST FIRST.**
  An offscreen document is the right host shape (DOM page, `WORKERS` reason,
  no lifetime limit for that reason, message passing to the service worker).
  But `mix-tunnel` starts its Web Worker from a **blob: object URL**, Nym's
  own browser-routing guide says that needs `worker-src 'self' blob:`, and
  Chrome MV3 restricts `worker-src` in `extension_pages` to `'self'`,
  `'none'`, `'wasm-unsafe-eval'` (plus localhost for unpacked). So the
  package as shipped may refuse to start its worker inside any extension
  page, offscreen included. This is testable in an hour and must be the
  first Tier 0 experiment, before scaffold decisions harden. Workarounds if
  it fails are in section 4. **CONTRADICTS BRIEF** in one respect: the brief's
  fallback ("run networking from an always-open extension page") hits the
  exact same CSP restriction, so it is not a fallback for this failure mode.
- **V10 (separate route per stranger): CONTRADICTS BRIEF.** There is exactly
  one tunnel per page/process: one Web Worker, one smolmix-wasm instance, one
  entry-gateway connection, one IPR exit, one DNS cache. `createMixFetch`
  does not create independent clients; a second setup rejects with
  `tunnel already initialised`. The brief's fallback ("a small pool of
  clients, assigned by stranger") is also not possible inside one page.
  Section 5 lists what separate routes would actually cost and what copy
  must change.

---

## 1. Package, version, API

- **CONFIRMED** Exact name `@nymproject/mix-fetch`, latest **3.1.2**
  (published 2026-12-14), ESM only, Apache-2.0, sole dependency
  `@nymproject/mix-tunnel@0.3.7` (exact pin in its package.json). Repository:
  `github.com/nymtech/nym`, directory `sdk/typescript/packages/mix-fetch`.
  Sources: npm registry metadata for both packages, tarball `package.json`.
- **CONFIRMED** API surface (tarball `dist/index.d.ts`):
  - `setupMixTunnel(opts?: SetupMixTunnelOpts): Promise<void>`
  - `mixFetch(input: MixFetchInput, init?: RequestInit): Promise<Response>`
    (real DOM `Response`; `url` empty, `redirected` false)
  - `createMixFetch(opts?: SetupMixTunnelOpts): Promise<typeof mixFetch>`
  - `disconnectMixTunnel(): Promise<void>`, `getTunnelState()`
  - `mixGetUrl(req, cancel?)` for ethers v6; viem via `http(url, { fetchFn: mixFetch, timeout: 60_000 })` — the README's own example is BSC (`bsc` chain, `bsc-dataseed.bnbchain.org`), and warns viem's 10 s default timeout is too short for the first request.
- **CONFIRMED** `SetupMixTunnelOpts` (mix-tunnel `dist/esm/types.d.ts`, all
  optional): `preferredIpr`, `preferredGateway`, `clientId`, `forceTls`,
  `disablePoissonTraffic`, `disableCoverTraffic`, `openReplySurbs`,
  `dataReplySurbs`, `dohEndpoints`, `storagePassphrase`, `connectTimeoutMs`,
  `iprAttemptTimeoutMs` (default 6000), `iprMaxAttempts` (default 5),
  `dnsTimeoutMs`, `tcpKeepaliveMs`, `tcpBufferSize`, `maxRedirects`, `debug`.
  Cover traffic and Poisson timing are **on by default**; disabling them
  trades timing-correlation resistance for latency/bandwidth.
- **CONFIRMED** Requirements: browser/WebView exposing `Worker`,
  `WebAssembly`, `Blob`, `URL.createObjectURL`; or Node.js ≥ 22 (separate
  build via the `node` export condition, wasm on the calling thread).
  A bundler that follows package imports is required (Vite/esbuild/webpack/
  rollup/parcel). Sources: mix-fetch README "Consumer build requirements",
  get-started page.
- **CONFIRMED** The mix-* family is new and the API is still settling; Nym
  advises pinning exact versions and expecting breaking changes.
  Source: mix-tunnel get-started.
- **CONFIRMED** Docs inconsistency to be careful with: the TypeDoc comment
  for `setupMixTunnel`/`createMixFetch` says "idempotent; safe to call
  multiple times", while get-started, architecture and browser-routing pages
  all say a second call **rejects** with `tunnel already initialised` and
  later options have no effect. The shipped JS delegates setup straight to
  the wasm, so treat the rejecting behaviour as real: memoise one setup
  promise, configure once.

## 2. Runtime needs

- **CONFIRMED** Architecture: `mix-fetch` is a thin facade. `mix-tunnel` owns
  **one Web Worker** hosting `smolmix-wasm` (Rust `smolmix`: IPR client,
  `smoltcp` userspace TCP/IP, `rustls` TLS with Mozilla CA bundle compiled
  in), reached over Comlink `postMessage`. Traffic: WebSocket (WSS by
  default via `forceTls`) to an entry gateway, 3 mix layers, exit at an IPR
  (Internet Packet Router) gateway, then clearnet to the destination.
  TLS terminates inside the wasm, end to end with the destination; the IPR
  sees destination IP/port and ciphertext for HTTPS, everything for HTTP.
  Sources: mix-* architecture page, mix-fetch overview, exit-security page.
- **CONFIRMED** Worker + WASM are **inlined**: no sibling `.wasm` asset to
  ship in the browser build. The worker script is base64 in the bundle,
  decoded at runtime into a `Blob` and started via `URL.createObjectURL`
  (verified in mix-tunnel `dist/esm/index.js`: `createBase64WorkerFactory`,
  `new Worker(url)`). Sizes: mix-tunnel browser chunk `dist/esm/index.js`
  ≈ **18 MB** unminified; tarball 8.8 MB; unpacked package 28.9 MB including
  the Node wasm (9.8 MB) we would not ship. Nym warns to expect "several
  megabytes gzipped", that the one long base64 line makes minification the
  memory-hungry build step (OOM `Killed`), and to code-split with dynamic
  `import()`. For Masque: load it only in the offscreen document, never in
  the popup bundle.
- **CONFIRMED (by absence in source + docs)** No `SharedArrayBuffer`,
  `Atomics`, or `crossOriginIsolated` anywhere in the browser bundle or the
  decoded worker, and no COOP/COEP requirement in the docs. Cross-origin
  isolation is not needed. This removes one common extension/WASM blocker.
- **CONFIRMED** Client identity/storage: in a browser, client keys and
  gateway registration persist in **IndexedDB** between page loads
  (`ClientStorage(client_id, passphrase)` in the worker; `clientId` defaults
  to `smolmix-wasm`, `storagePassphrase` optional). In Node it is in-memory
  `fake-indexeddb`, so each process is a new identity and setup is slower.
  For Masque the offscreen document's extension origin gives persistent
  IndexedDB; whether we set a `storagePassphrase` derived from the keyring
  is a design decision to record (the identity is linkable across sessions
  at the entry gateway either way; a fresh identity per session is the
  alternative, at setup-time cost).
- **CONFIRMED** Exit selection: by default the client auto-discovers an IPR
  exit from the network topology (up to `iprMaxAttempts` candidates);
  `preferredIpr` pins one, and a pinned-but-offline exit **fails rather
  than falling back**. Entry gateway is likewise chosen from topology;
  `preferredGateway` exists in the types (the migration page says the v1
  option was "replaced by preferredIpr", yet 0.3.7 still ships the field —
  treat entry pinning as undocumented until tested).
- **CONFIRMED** DNS: v3 resolves hostnames with DNS-over-HTTPS **inside the
  tunnel** (`dohEndpoints`, IP-literal hosts only; defaults Quad9, then
  Cloudflare, then Google — wasm strings show `9.9.9.9`, `1.1.1.1`,
  `8.8.8.8` `/dns-query`). The resolver sees queries arriving from the exit,
  not from the user, but does see every hostname looked up. These DoH
  connections travel through the mixnet; they are not clearnet and need no
  CSP entry.
- **NOT FOUND** Any documented request/response **size limit** for
  `mixFetch`. The practical ceiling is throughput (section 6) and SURB
  budgets (`openReplySurbs`/`dataReplySurbs`) for replies. Large JSON-RPC
  responses (log scans) will be slow; chunking/pagination is on us.

## 3. Clearnet flows and exact CSP

- **CONFIRMED** Exactly two clearnet flows belong to the tunnel itself, and
  every routing report must list them:
  1. **nym-api topology/exit discovery:** `https://validator.nymtech.net`
     (ordinary HTTPS, before any mixnet traffic exists; also re-contacted
     later for topology refresh).
  2. **Entry gateway connection:** `wss://<gateway-host>`, usually port
     **9001**, each gateway announces its own host/port in the topology.
     Hostnames are only known at runtime and **cannot be enumerated** in
     CSP in advance.
  Source: routing-report page, part 1.
- **CONFIRMED** Nym's recommended browser CSP shape:
  `connect-src 'self' wss: https://validator.nymtech.net …; worker-src 'self' blob:;`
  Mixnet payload destinations never appear in `connect-src`; leaving a
  routed host out blocks every direct path to it while the mixnet path
  keeps working. Omitting the nym-api host makes the tunnel fail at startup
  with a gateway-selection error that never mentions CSP.
  Source: browser-routing page, "Enforcing with Content Security Policy".
- **CONFIRMED** For Masque's manifest, the extension-pages policy therefore
  needs at minimum:
  - `script-src 'self' 'wasm-unsafe-eval'` (WASM compilation; the one
    relaxation MV3 permits)
  - `object-src 'self'`
  - `connect-src 'self' https://validator.nymtech.net wss:`
  - plus the IP-echo host **only** if the direct half of the IP check runs
    from an extension page (Nym's example uses `https://api.ipify.org`;
    alternatives named: `icanhazip.com`, `checkip.amazonaws.com`). That
    allowance is a deliberate, consented hole; the PLAN.md alternative
    (direct half from the landing/test-dapp page) avoids it.
  - `worker-src 'self' blob:` is what Nym requires — and is the problem in
    section 4.
- **CONFIRMED, with a consequence for Leak Guard honesty:** `connect-src
  wss:` is broad by necessity. It blocks direct `fetch`/XHR to routed HTTPS
  hosts, but it **permits a direct WebSocket to any `wss://` endpoint**,
  including a wss RPC endpoint. CSP alone therefore does not prove "no
  bypass"; the runtime guard must also wrap `WebSocket` (and
  `navigator.sendBeacon`/`EventSource`, which `connect-src` does govern),
  and the routing report must name this limit. Nym's own leak-guard snippet
  wraps `fetch` + `XMLHttpRequest` only and lists what it cannot see.
- **NOT FOUND / verify empirically:** the wasm binary contains other
  endpoint strings (`rpc.nymtech.net`, `nymvpn.com/api`, fronting hosts).
  The docs name only `validator.nymtech.net` as the bootstrap host. Do not
  pre-allow extra hosts; the Tier 0 test's network panel decides whether
  anything else is contacted, and the report lists what is actually seen.

## 4. V9 — offscreen document hosting

- **CONFIRMED** Offscreen documents fit the shape: hidden extension page
  with full DOM, created by the service worker, `WORKERS` reason exists
  precisely for spawning workers, only `AUDIO_PLAYBACK` has a lifetime
  limit (other reasons do not), one offscreen document per extension per
  profile at a time, communication by message passing. Sources: Chrome
  offscreen API reference and MV3 offscreen blog post.
- **NOT FOUND** Any official Nym guidance or example for Chrome extensions,
  MV3 service workers, or offscreen documents. The ENS demo page says its
  pattern "applies to … a browser extension wallet" but is a web page demo;
  nothing addresses extension CSP. We are off the documented path and must
  prove it ourselves.
- **CONFIRMED risk — the blob worker vs MV3 CSP:** mix-tunnel starts its
  worker from a blob: object URL; Nym requires `worker-src 'self' blob:`;
  Chrome MV3 allows only `'self'`, `'none'`, `'wasm-unsafe-eval'` (and
  localhost, unpacked only) as `worker-src`/`script-src`/`object-src`
  values in `extension_pages`. Whether Chrome treats a blob: worker whose
  inner origin is the extension origin as `'self'` is exactly what the
  Tier 0 test must settle; secondary sources report blob workers blocked
  under MV3 extension CSP. **Test this before anything else in Tier 3's
  dependency chain** — it is a one-hour throwaway extension: offscreen
  document, `setupMixTunnel()`, one `mixFetch` to an IP echo, direct
  `fetch` to the same host refused by CSP.
- **Workarounds if the blob worker is refused, in order of preference:**
  1. **Sandboxed page inside the offscreen document.** Chrome sandbox pages
     have their own CSP with no MV3 value restrictions, so
     `worker-src 'self' blob:` plus the connect-src above can live there;
     the offscreen page iframes it and bridges by `postMessage`. Costs:
     sandbox pages have no extension APIs (we need none there) and a unique
     origin — whether IndexedDB persists there (client identity across
     restarts) must be tested; if not, every browser restart is a fresh
     identity and slower setup. Leak Guard enforcement still holds, under
     the sandbox CSP, and the report must say so.
  2. **Build-time patch/fork of mix-tunnel** so the worker loads from a
     packaged extension file (`worker-src 'self'`) instead of a blob. The
     package is Apache-2.0 and the worker code is already in the bundle;
     but it is a maintained fork of a fast-moving, pre-stable package.
  3. Always-open extension page: **does not help** (same `extension_pages`
     CSP). Recorded here so nobody reaches for it as the fallback.
- **CONFIRMED** One-shot lifecycle interacts with offscreen lifetime:
  after `disconnectMixTunnel()` the wasm is unusable until page reload.
  Recovery from a failed/dead tunnel therefore means closing and
  recreating the offscreen document (or reloading the sandbox iframe), not
  calling setup again. `getTunnelState()` exposes
  `connecting | ready | shutting_down | shutdown | failed` with a tagged
  failure reason (`task_exited`, `task_panicked`, `exit_silent` — the last
  after 60 s of unanswered packets to ≥2 destinations). The wallet UI needs
  a real "mixnet down, requests refused" state driven by this, fail-closed.

## 5. V10 — separate route per stranger

- **CONTRADICTS BRIEF.** One tunnel per page/process is architectural, not a
  setting: "a single connection to the entry gateway, a single IPR exit,
  and a single DNS cache are shared across all your mixFetch / mixDNS /
  MixWebSocket traffic" (architecture page). `createMixFetch` returns the
  same shared `mixFetch`; there is no per-instance identity, session, or
  exit. All strangers' requests leave from the **same exit IP**, paced by
  the same Poisson send queue.
- **Consequence to state honestly:** destinations (e.g. one RPC provider)
  see several stranger addresses arriving from one exit IP, and can
  correlate them by timing and exit even though nothing on-chain links
  them. The p04 copy "Sees your IP: No · own mixnet route" and p12
  "Separate route per stranger" cannot ship as drawn. Honest copy:
  IP hidden behind a shared Nym exit; strangers unlinkable on-chain.
  Mitigations available without new tunnels: cover traffic/Poisson left
  **on**, request batching and jitter in our wrapper, not querying all
  strangers in one burst, and (if we accept the trust trade) different RPC
  endpoints per stranger so no single provider sees the whole set.
- **What real separation would cost (not recommended for the hackathon):**
  one tunnel per separate browsing context — e.g. several sandboxed iframes
  inside the one offscreen document, each loading its own ~18 MB chunk,
  own identity, own cover-traffic stream (~55 packets/s each, idle
  included), own 4–30 s setup. Or sequential tunnels: tear down and
  recreate the host page per stranger session, paying full setup each
  switch. Either is a Tier 3 scope explosion; record the decision and move
  on. If judges ask, the routing report already frames Nym as network
  privacy, and the shared-exit limit belongs in its honest-limits section.

## 6. Known limitations

- **CONFIRMED Latency:** tunnel setup **4–30 s** once per page/process;
  first request to a host several seconds (5.7 s in one Nym test: DNS +
  TCP + TLS through the mixnet); later JSON-RPC calls ≈ **0.6–2.6 s** vs
  ≈0.1 s direct (Nym's Dec 2026 BSC mainnet test runs). Sequential
  dependent calls each pay a full round trip; concurrent calls each open
  their own connection/TLS handshake and queue behind the Poisson sender.
  Design for it: bring the tunnel up early, warm up, bound concurrency,
  batch RPC, never chain dependent routed calls in one user action.
- **CONFIRMED Throughput:** default pacing ≈50 main-stream + 5 loop-cover
  packets/s, 2 KB Sphinx payloads, ceiling on the order of **100 KB/s**,
  sent at that rate even when idle (cover traffic). Bulk transfer, large
  log scans and streaming are the weak case; small independent requests
  (balance, quote, broadcast) are the strong case.
- **CONFIRMED** `mixFetch` is not a perfect `fetch`: no cookies/credentials
  (`credentials:'include'` ignored), no HTTP cache, no CORS preflight (IPR
  exit policy applies instead), no service-worker interception, only
  `method`/`headers`/`body`/`redirect` reach the network, abort rejects
  the promise but **does not cancel** the in-tunnel request (never abort a
  payment after calling it; a timeout retry leaves two requests in
  flight), `Accept-Encoding` forced to `identity` (larger bodies over the
  slow path), browser-shape default headers injected (UA/Accept/
  Accept-Language) with no TLS-fingerprint impersonation.
- **CONFIRMED** Exit policy: every IPR enforces the same governance deny
  list of destination ports/addresses; a refused port cannot be fixed
  client-side. HTTPS (443) and WSS are the safe assumption; any nonstandard
  RPC/relayer port must be checked against the current policy before we
  depend on it.
- **CONFIRMED** WebSockets through the mixnet exist but are a separate
  package, `@nymproject/mix-websocket` (`MixWebSocket`, ws/wss, same shared
  tunnel). `mixFetch` itself is HTTP(S) only. A library opening its own
  `WebSocket` bypasses everything unless adapted — relevant to any SDK
  that wants a wss RPC subscription.
- **CONFIRMED** Failure behaviour: HTTP 4xx/5xx resolve normally;
  transport/DNS/TLS/exit-policy failures reject with a plain `Error` (no
  typed class; match on message). The client retries failed connections
  internally, so a slow request may be a silent reconnection. Fail-open vs
  fail-closed is our code's choice; Nym warns the common failure is an
  accidental fail-open in a `catch`/retry helper. Masque stays fail-closed:
  no direct fallback anywhere, including error paths in third-party SDKs.
- **CONFIRMED** What the destination still sees: request content, timing,
  and any identifier the request carries (the stranger address itself).
  The entry gateway sees our IP but not destinations; the IPR sees
  destination IP/port but not who we are.

## 7. Routing report — what the Nym track proof must contain

From Nym's routing-report guide (the same four parts the brief lists),
with the pass conditions from its checklist:

1. **Outbound flows:** every destination the app contacts, including
   library/SDK requests, marked mixnet or clearnet; a reason for each
   clearnet flow; the two tunnel flows (nym-api, entry gateway) always
   listed. Browser sources we cannot route (cross-origin iframes, vendor
   SDK contexts, third-party WebSocket relays, browser-initiated requests)
   named if present.
2. **Source IP:** one echo service, same service both paths, two different
   addresses; name the service; optionally match the mixnet address
   against a known exit gateway IP. **Redact the direct IP** before
   sharing (documentation address, e.g. `203.0.113.7`) — the committed
   report must not publish Vickman's real IP.
3. **Bypass check:** in the browser, leak-guard detection **plus** CSP
   enforcement, including a shown instance of CSP blocking a direct
   request; name the mechanism and its limits (the `wss:` allowance, what
   the guard cannot see). A clean leak-guard run prints nothing, so the
   report must show the guard was installed, not just silent.
4. **Latency:** median of several runs per flow, mixnet vs direct, at
   least 3 real flows (brief), tunnel setup time on its own line.
   Direct baselines are themselves clearnet flows and must be listed as
   such with that reason.

## 8. Decisions this spike forces (for DECISIONS.md)

1. Tier 0 first experiment: blob worker under MV3 `extension_pages` CSP in
   an offscreen document. If refused → sandboxed-iframe host (test
   IndexedDB persistence there) or packaged-worker fork. Always-open page
   is not a fallback.
2. Route-per-stranger is cut as designed; copy on p04/p12 changes to shared
   exit, mitigations in section 5. No client pool.
3. Pin `@nymproject/mix-fetch@3.1.2` / `mix-tunnel@0.3.7` exactly; expect
   breaking changes; dynamic-import the chunk only in the offscreen host.
4. CSP as section 3, with the echo-host allowance decided by where the
   direct IP check runs; Leak Guard wraps `fetch`, XHR **and** `WebSocket`.
5. Cover traffic + Poisson stay on (privacy claim depends on it); latency
   budget in UX copy uses Nym's measured ranges, replaced by our own
   medians in the report.
6. Tunnel recovery = recreate host document; UI fail-closed state from
   `getTunnelState()`.

## Sources (all checked 2026-12-29)

- https://nym.com/docs/developers/mix-fetch
- https://nym.com/docs/developers/mix-fetch/get-started
- https://nym.com/docs/developers/mix-fetch/guides
- https://nym.com/docs/developers/mix-fetch/migration
- https://nym.com/docs/developers/mix-tunnel
- https://nym.com/docs/developers/mix-tunnel/get-started
- https://nym.com/docs/developers/mix-tunnel/guides
- https://nym.com/docs/developers/mix-architecture
- https://nym.com/docs/developers/browser-routing
- https://nym.com/docs/developers/integrating
- https://nym.com/docs/developers/routing-report
- https://nym.com/docs/developers/exit-security
- https://nym.com/docs/developers/limitations
- https://nym.com/docs/developers/smolmix
- https://developer.chrome.com/docs/extensions/reference/api/offscreen
- https://developer.chrome.com/docs/extensions/develop/migrate/improve-security
- https://developer.chrome.com/blog/Offscreen-Documents-in-Manifest-v3
- npm registry metadata + tarballs: `@nymproject/mix-fetch@3.1.2`
  (https://registry.npmjs.org/@nymproject/mix-fetch/-/mix-fetch-3.1.2.tgz),
  `@nymproject/mix-tunnel@0.3.7`
  (https://registry.npmjs.org/@nymproject/mix-tunnel/-/mix-tunnel-0.3.7.tgz)
  — `package.json`, READMEs, `dist/*.d.ts`, and text inspection of the
  browser bundle/worker (worker construction, singleton, storage, absence
  of SharedArrayBuffer). Package code was read, not executed.

## Addendum 2026-12-29 — blob-worker test RUN (throwaway extension)

Test: MV3 extension, `extension_pages` CSP
`script-src 'self' 'wasm-unsafe-eval'; object-src 'self';
connect-src 'self' https://validator.nymtech.net wss: https://api.ipify.org`,
`@nymproject/mix-fetch@3.1.2` bundled (18.5 MB esbuild IIFE), Chromium
via Playwright, VM egress through a local forwarding proxy.

**Direct extension page (offscreen shape): blob worker is NOT blocked.**
Console: `[smolmix] starting tunnel...`, storage opened, cryptographic
keys loaded, `Websocket to "wss://gateway26.petroff-staking.space:9001/"
is now open!` (second run: `bwnymalpha.gutss.website:9001`). No CSP
violation. Tunnel setup then failed in this VM only:
`gateway client error: Connection closed normally` after ~30 s of
handshake, consistent across two gateways — the VM egress proxy
(MITM TLS, auth) appears to kill the long-lived gateway websocket.
Full mixFetch round-trip therefore remains unproven in the VM and must
be re-run in Vickman's Chrome; the CSP question itself is settled.

**Sandboxed iframe variant: FAILS as shipped.**
`storage error: failed to open the db file: Version cannot be zero` —
the sandbox page's unique origin breaks mix-tunnel's IndexedDB identity
store. Sandbox workaround is dead unless identity storage is patched.

**Decision:** Tier 3 hosts mixFetch directly in the offscreen document.
No sandbox, no packaged-worker fork. Remaining Tier 3 risks are
network-shaped (gateway handshake, latency, exit policy), not CSP.
