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
  Foundry tests.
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
- [x] Public repo decision: Vickman chose create + push Dec 29.
- [ ] Vickman asks organizers about multi-track entry (before Jan 3).

Tier 1 starts when the deploy lands or Vickman says to proceed without it.
