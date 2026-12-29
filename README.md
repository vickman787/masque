<p align="center"><img src="extension/public/mark.svg" width="96" alt="Masque" /></p>

# Masque — every dapp meets a stranger

![CI](https://github.com/vickman787/masque/actions/workflows/ci.yml/badge.svg)
![Tracks](https://img.shields.io/badge/Privacy%20Pools%20·%20Nym%20·%20Zama-7C5CFF)

Masque is a BNB Chain browser-extension wallet that gives every dapp its own
fresh address (a "stranger"), funds each stranger privately through
**Privacy Pools v2** so it can't be linked to your main wallet, hides your IP
from every server through the **Nym mixnet**, and blocks drainer signatures
before you sign with a **signature firewall**. It also includes stealth
receiving and a **Zama** confidential-balance vault.

**The money meaning:** connect to a malicious dapp and the worst case is the
small balance you chose to fund that stranger with. Your main wallet, your
other strangers, and your IP are never exposed to it.

Built by Verdikt Labs for the BNB Chain Privacy Hackathon (HackQuest).
Plan: [docs/PLAN.md](docs/PLAN.md) · Decisions: [docs/DECISIONS.md](docs/DECISIONS.md)
· Progress: [docs/PROGRESS.md](docs/PROGRESS.md) · Routing report: [docs/ROUTING-REPORT.md](docs/ROUTING-REPORT.md)

## Verify in 90 seconds (no keys, no funds)

```
npm install
npm test            # unit tests
npm run build       # dist/ is the unpacked extension
node e2e/tier1.mjs  # wallet, hidden-until-enabled, connect stranger, drainer blocked
node e2e/tier3.mjs  # Leak Guard fail-closed: blocked requests, zero direct
```

In Chrome: `chrome://extensions` → Developer mode → Load unpacked → `dist/`,
create a wallet, open any dapp, click the Masque toolbar icon and choose
"Use Masque here". Masque is hidden from every site until you enable it there.

Contracts: `forge test --root contracts -vv` (6/6)

## Measured evidence

| # | Claim | Proof |
| --- | --- | --- |
| 1 | A dapp only ever receives its own stranger, never main or another stranger | `extension/src/lib/strangers.test.ts`, e2e tier1 connect assertion |
| 2 | Unlimited approvals are blocked with an exact-amount alternative | `extension/src/lib/firewall.test.ts`, e2e tier1 Claim flow, `docs/tier1-blocked.png` |
| 3 | Seed is AES-GCM encrypted at rest (PBKDF2 600k or passkey PRF) | `extension/src/lib/keyring.test.ts` |
| 4 | Privacy Pools config matches live Sepolia/BNB deployments; relayer info read from `/v1/details` at runtime | `extension/src/lib/pools.test.ts`, `docs/spikes/privacy-pools.md` |
| 5 | Note state is encrypted at rest, chain-namespaced | `extension/src/lib/poolStorage.test.ts` |
| 6 | Mixnet on + tunnel down = blocked, never direct; zero direct requests in e2e | `extension/src/lib/routing.test.ts`, e2e tier3, `docs/ROUTING-REPORT.md` |
| 7 | Extension CSP allows direct connections only to Nym hosts | `extension/src/lib/manifest.test.ts` |
| 8 | Stealth sender/receiver derive the same one-time address; receiver key controls it | `extension/src/lib/stealth.test.ts` |
| 9 | Zama vault config matches spike-verified BSC testnet addresses | `extension/src/lib/zama.test.ts`, `docs/spikes/platform.md` |
| 10 | Test dapp drainer pulls whole balance if approved; safe swap is exact | `contracts/test/Arcade.t.sol` 6/6 |

## Sponsor integration

| Sponsor | What Masque uses | Where |
| --- | --- | --- |
| Privacy Pools v2 | `@0xbow/privacy-pools-v2-sdk@1.1.0`, deposit → ASP approval → relayed withdrawal to stranger, private send, ragequit, encrypted note storage | `extension/src/lib/pools.ts` |
| Nym | `@nymproject/mix-fetch@3.1.2` in the offscreen document; all RPC/ASP/relayer/IPFS traffic routed; Leak Guard CSP; exportable routing report | `extension/src/offscreen/main.ts`, `extension/src/lib/routing.ts` |
| Zama | `@zama-fhe/sdk@3.10.0`, `bscTestnet` preset, shield USDCMock → cUSDCMock (ERC-7984), encrypted balance handle | `extension/src/lib/zama.ts` |

## Networks, honestly

Privacy Pools v2 has no BNB testnet deployment. The full flow is proven on Sepolia with 0xbow's live approval service; the same code passes a simulated deposit on BNB Chain mainnet. Everything else (strangers, firewall, stealth, Zama, test dapp) runs on BNB testnet.

## How it works

```
dapp ──connects──▶ Stranger #N (fresh address, capped by funding)
                        ▲ funded privately: main ─▶ Privacy Pools ─▶ relayed withdrawal
firewall ──decodes every signature, blocks unlimited approvals / eth_sign / 7702
network ──every wallet request through Nym mixFetch, CSP Leak Guard blocks direct
main wallet ──never returned to any dapp, ever (test-proven)
```

## Status and honest limits

All five build tiers are complete in code (Dec 29, 2026). Live proofs that
need funds are still pending and labelled as such in
[docs/PROGRESS.md](docs/PROGRESS.md): a real Sepolia Privacy Pools deposit →
ASP approval → relayed withdrawal, a live Nym tunnel round-trip in a normal
Chrome, BSC testnet contract deployment, stealth announce/scan, and a live
Zama shield. Nothing in this README claims those yet.

- Dapps still see the stranger's own activity on their app.
- Timing and amount correlation is possible; the UI suggests round amounts
  and a delay before using funds.
- Privacy Pools withdrawals need 0xbow approval (the association set),
  which can take up to 7 days. Minimum relayable native deposit is 0.02 BNB.
- The mixnet hides your IP, not your on-chain data, and adds seconds of
  delay. All strangers share one mixnet exit IP (one tunnel per wallet);
  per-stranger routes do not exist in mix-fetch and we do not claim them.
- The dapp website itself still loads from your IP.
- Max loss is a funding cap, not a smart-contract guarantee.
- Zama is BSC testnet only, with mainnet planned for Q1 2027.
- Stealth shared-secret hashing uses the 33-byte compressed encoding
  (ScopeLift variant); cross-implementation ambiguity is documented in
  `docs/spikes/platform.md`.

## Licence

MIT
