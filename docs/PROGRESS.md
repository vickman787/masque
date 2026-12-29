# Progress

Demo note per tier: what works, how to try it, BscScan links, what's left.

## Tier 0 — scaffold + spikes (started Dec 29, 2026)

### What works (verified Dec 29)
- Extension builds (`npm run build`), typechecks, lints, unit tests pass
  (4/4: MV3, Leak Guard CSP `connect-src 'self'`, no auto-injected content
  scripts, no broad host permissions).
- Unpacked extension loads in Chromium (Playwright e2e, `node e2e/tier0.mjs`):
  popup renders p01 Welcome (`docs/tier0-popup.png`, buttons disabled until
  Tier 1 wires the keyring), options page renders the d01 shell with "—"
  figures, background service worker answers ping.
- Theme tokens, icons and mark copied from `design/screens.html` and
  `brand/`; Inter bundled locally, no web font call.
- Contracts compile and pass Foundry tests 6/6 (`forge test --root contracts`):
  faucet + cooldown, claim drains after unlimited approval, claim fails
  without approval, safe swap exact-approval only. One real bug found and
  fixed: faucet cooldown blocked the first claim at low block timestamps.
- Test dapp page (d02) written: Claim reward = unlimited approval + claim,
  Safe swap = exact 10 tUSDT approval + safeSwap, faucet button. Selectors
  verified with `cast sig`. Shows "—" until contracts are deployed.
- CI workflow: typecheck, lint, unit tests, build, built-manifest CSP check,
  Foundry tests. First run on GitHub passed Dec 29 (run #1, commit 9fcb696,
  check 19s + contracts 12s): https://github.com/vickman787/masque/actions
- All 12 VERIFY spikes done, a day early. Detail in `docs/spikes/`,
  verdicts in `docs/DECISIONS.md`. Headlines:
  - Privacy Pools Tier 2 is a GO. SDK 1.1.0 (no 1.2.0), BNB mainnet
    deployment real and officially documented, Sepolia-only built-ins,
    min 0.02 BNB, plain USDT not shieldable (ppUSDT shares), ASP approval
    up to 7 days so pre-deposit early.
  - Nym: offscreen is the right host but mix-tunnel's blob: worker may be
    refused by MV3 CSP — one-hour throwaway test before Tier 3 code, with
    sandboxed-iframe and packaged-worker workarounds ranked.
  - V10 contradicts the brief: one tunnel, one exit IP for all strangers.
    p04/p12 copy must change to shared-exit honesty.
  - Passkey PRF viable in extension pages; 7702 live on BSC with no
    standard signing RPC; `eth_simulateV1` works on BSC RPCs;
    `eth_getLogs` disabled on public mainnet endpoints; canonical stealth
    announcer/registry already on BSC 56/97; Zama confirmed on BSC testnet
    with addresses; HackQuest terms match the brief, multi-track rule not
    written anywhere.

### How to try it
```
npm install
npm run build        # dist/ is the unpacked extension
node e2e/tier0.mjs   # loads it in Chromium and checks popup/options/ping
```
Or in Chrome: `chrome://extensions` → Developer mode → Load unpacked →
`dist/`. Click the Masque icon: p01 Welcome.

Contracts locally: `forge test --root contracts -vv`
(Foundry: https://book.getfoundry.sh/getting-started/installation)

### BscScan links
None yet. TestUSDT + Arcade deploy to BSC testnet is blocked on a deployer
wallet with testnet BNB (see below). No mainnet funds touched.

### What's left in Tier 0
- [ ] Deploy TestUSDT + Arcade to BSC testnet, verify on BscScan, write
      `testdapp/config.json` with the addresses. Testnet deployer generated
      Dec 29: `0x9d71a4d2c6e8C23B0C7894A79CF8F2063567a4Eb` (key in `.env`,
      gitignored, testnet only, balance 0). Needs testnet BNB from a faucet.
- [x] Public repo: https://github.com/vickman787/masque created and pushed
      Dec 29, all 47 files, CI green.
- [ ] Vickman asks organizers about multi-track entry (before Jan 3).

Tier 1 starts when the deploy lands or Vickman says to proceed without it.

## Tier 1 — core wallet, strangers, firewall (done Dec 29, ahead of Jan 1)

### What works (verified Dec 29)
- Tests first, then implementation: **27/27 unit tests** (keyring encryption
  round-trip/wrong-password/tamper/PRF-key, derivation paths, firewall
  decoding, stranger isolation incl. never-main/never-other-stranger,
  24h sessions, manifest Leak Guard).
- **E2E PASS** (`node e2e/tier1.mjs`, unpacked extension in Chromium):
  create wallet through the UI (p01 → p02 password → backup step 3 → p03
  home), `window.ethereum` undefined before enable and injected only after
  "Use Masque here", connect prompt p05 returns exactly one stranger,
  main wallet address checked not exposed, unlimited Claim approval shows
  p08 "Unlimited approval blocked" with "Allow exactly 10", exact Safe
  swap approval shows p07 review, blocked count increments.
  Screenshots: `docs/tier1-home.png`, `tier1-connect.png`,
  `tier1-blocked.png`, `tier1-review.png`, `tier1-backup.png`.
  RPC is mocked in the VM e2e (egress proxy auth); the live BSC testnet
  endpoint is verified separately with cast (chain 97). Balances are real
  RPC reads in a normal Chrome.
- Screens: p01 welcome, p02 secure (passkey PRF best-effort + password),
  backup step 3, import, unlock, p03 home, strangers list, p04 stranger
  detail (shared-exit honesty copy: "Mixnet from Tier 3"), p05 connect,
  p07 review, p08 block, p09 firewall tab with open approvals + Revoke,
  p10 send (public; private/stealth labelled with their tiers), receive,
  settings (network switch, lock), privacy tab honest Tier 3 placeholder.
- Firewall: unlimited approve/increaseAllowance blocked with exact
  rewrite, setApprovalForAll(true) blocked, eth_sign blocked,
  personal_sign hex-disguised blocked, Permit/Permit2 unlimited blocked,
  7702 type-4/authorizationList/auth-signing blocked, non-BNB chains
  blocked. Registry encrypted at rest with a seed-derived key.
- Decisions recorded: host_permissions for user-click injection only;
  CSP connect-src allows exactly the two official BSC RPC hosts until
  Tier 3 replaces them with Nym hosts.

### How to try it
```
npm install && npm run build && node e2e/tier1.mjs
```
In Chrome: load unpacked `dist/`, create a wallet, open the test dapp,
click Masque → "Use Masque on this site", reload, Connect.

### BscScan links
None yet: testnet deploy still waits on faucet BNB for the deployer.

### What's left
- [ ] BSC testnet deploy + BscScan verify (faucet).
- [ ] Passkey PRF test in Vickman's Chrome profile (best-effort code shipped).
- [ ] Simulation label: eth_simulateV1 wiring lands with Tier 2 flows;
      review screen currently says decoded intent only.
- Tier 2 next: Privacy Pools on Sepolia (needs Sepolia test ETH address
  amount confirmed), pre-deposit early because ASP can take 7 days.

## Tier 2 — Privacy Pools (started Dec 29, ahead of Jan 5)

### What works (verified Dec 29)
- SDK `@0xbow/privacy-pools-v2-sdk@1.1.0` integrated, lazy-loaded
  (3.87 MB chunk, gzip 1.64 MB, only loads on private funding).
- **34/34 unit tests**: Sepolia/BNB configs exact, canonical
  SecretDerivation payload, protocol keys deterministic per main wallet,
  minimum-amount validation (0.02 BNB), p06 step mapping.
- Live endpoint checks Dec 29: Sepolia RPC chain 11155111, dev ASP
  public key matches spike, staging relayer `/v1/details` returns
  entrypoint/poolVault matching the deployment and relayer signer
  `0x4Ba5…f7`. Live relay contract differs from the quickstart's
  processorAddress, so relayer info is derived at runtime from
  `/v1/details` via `relayerInfoFromDetails`, never hand-copied.
- Flow wired: background `masque:fundPrivate` (mainnet requires explicit
  exact-amount confirmation flag), register keystore if needed, deposit,
  discover notes, relayed withdraw to stranger when an ACTIVE note
  exists; p06 fund screen with Sepolia/BNB switch and honest ASP wait
  copy; ragequit helper present.
- CSP connect-src now lists exactly: BSC RPCs, Sepolia RPC, dev+prod
  ASP, staging+prod relayers, ipfs.io for circuit artifacts. Tier 3
  replaces these with Nym hosts.

### What's left in Tier 2
- [ ] Sepolia test ETH in the main wallet, then a real deposit ->
      ASP approval -> relayed withdrawal to a stranger, with tx hashes.
- [x] Note persistence: EncryptedPoolStorage (AES-GCM, seed-derived key,
      chain-namespaced) over chrome.storage.local, wired via
      withStorageService; 38/38 tests incl. plaintext-hidden-at-rest and
      wrong-key rejection.
- [x] Private send tab wired to the same flow (Sepolia/BNB switch,
      exact-amount mainnet warning); batch/ppUSDT only if time
      (Sepolia relay cannot prove batch/stealth/yield).
- [x] NO mainnet spending (Vickman, Dec 29). Sepolia + BNB testnet only; mainnet eth_call simulation in PROOF.md. Was:
      registerKeystore gas included in the ask.

## Tier 3 — Nym mixnet + Leak Guard (started Dec 29, ahead of Jan 8)

### What works (verified Dec 29)
- Offscreen document hosts `@nymproject/mix-fetch@3.1.2` directly
  (blob-worker test Dec 29: no CSP violation; sandbox variant dead).
  18.4 MB lazy chunk, gzip 6.5 MB, loads only in the offscreen host.
- Leak Guard routing decision is pure and tested: mixnet on + tunnel
  not up = **blocked**, never direct; direct only when the user
  explicitly turns mixnet off. **43/43 unit tests.**
- Background RPC (balances, reads, sends, dapp reads) goes through the
  routed transport; route log records host/route/latency/outcome only,
  capped, with summary for the routing report.
- p12 Privacy tab is real: mixnet on/off, tunnel state, exit IP check
  through the tunnel, mixnet/blocked/direct counts, median latency,
  shared-exit honesty copy. Stranger detail says "Shared mixnet exit".
- **E2E PASS** (`node e2e/tier3.mjs`): mixnet defaults on, tunnel
  starting in the VM, balances fail closed with the Leak Guard error,
  route log shows blocked entries and **zero direct requests**.
  Tier 1 e2e still passes with mixnet explicitly off.

### What's left in Tier 3
- [ ] Live tunnel round-trip in Vickman's Chrome (VM egress proxy kills
      the gateway websocket; exit IP + latency for 3+ real flows).
- [x] Privacy Pools SDK traffic through mixFetch: RoutedHttpClient
      (ASP/relayer/IPFS, binary-safe for circuit artifacts), wallet
      client fetchFn, and ViemRPCInteractor over a routed public
      client. Final Leak Guard CSP: connect-src 'self' +
      validator.nymtech.net + wss: + api.ipify.org only; direct RPC is
      CSP-blocked even with mixnet off (46/46 tests, e2e fail-closed).
- [x] d01 privacy report live from route log + wallet state, Export
      downloads ROUTING-REPORT.md + routing-report.json; committed
      docs/ROUTING-REPORT.md records the Dec 29 fail-closed run and
      names the broad wss: CSP limit honestly (48/48 tests).

## Tier 4 — Stealth receiving (Dec 29, ahead of Jan 11)

### What works (verified Dec 29)
- ERC-5564 scheme 1 (secp256k1) in `lib/stealth.ts`: spending/viewing
  keys from reserved seed branches, `st:bnb:` meta-address encode/parse,
  one-time address generation, view-tag announcement checking, stealth
  private key derivation. Shared-secret hashing uses the 33-byte
  compressed encoding (ScopeLift variant; ambiguity documented in
  docs/spikes/platform.md V8).
- **53/53 tests**: sender and receiver derive the same one-time address,
  receiver's derived private key controls it, fresh address per payment,
  wrong view tag / wrong keys do not match.
- Send tab: Stealth mode pays a meta-address and announces on the
  canonical announcer `0x55649E01…45564` (code-confirmed on BSC 56/97).
- Receive screen p11: show meta-address, scan announcements
  (eth_getLogs through the routed transport, view-tag filtered).
- Tier 1 + Tier 3 e2e still pass.

### What's left in Tier 4
- [ ] Live testnet announce + scan round-trip (needs testnet BNB;
      BSC public mainnet RPC disables eth_getLogs, scanning strategy
      for mainnet still to settle).
- [ ] Sweep found stealth balances to a stranger/main.
- [ ] ERC-6538 registry registration of the meta-address.

## Tier 5 — Zama confidential vault (Dec 29, tiers 1–4 done)

### What works (verified Dec 29)
- `@zama-fhe/sdk@3.10.0` lazy-loaded; `bscTestnet` preset matches the
  spike (registry 0x84c5…Db43, relayer relayer.testnet.zama.org).
- `lib/zama.ts`: shield USDCMock → cUSDCMock via WrappedToken.shield,
  encrypted balance handle read, amount validation (6 decimals,
  uint64 bound). RPC through the routed Leak Guard transport.
- p13 vault screen from Home, honest copy (amounts/balances private;
  addresses/timing are not).
- **55/55 tests**, build green (TFHE WASM ~1.7 MB lazy chunks),
  Tier 1 + Tier 3 e2e pass.

### What's left in Tier 5
- [ ] Live shield on BSC testnet (needs testnet BNB + USDCMock;
      relayer traffic routing through mixFetch still to verify —
      SDK relayer calls may bypass the routed transport).
- [ ] Decrypt-balance permit flow in UI; unshield.

## Tier 6 — Ship prep (started Dec 29)

- Judge-first README: badges, money meaning, 90-second no-keys verify,
  10-row measured evidence table, sponsor table, honest pending proofs.
- Landing page in `site/` matching d03 (hero, four cards, real
  screenshots), screenshot `docs/tier6-landing.png` verified visually.
- Left: deploy landing + test dapp, demo video, X post, HackQuest
  submission (approval first), organizer multi-track question by Jan 3.
