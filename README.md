<p align="center"><img src="extension/public/mark.svg" width="96" alt="Masque" /></p>

# MASQUE

![CI](https://github.com/vickman787/masque/actions/workflows/ci.yml/badge.svg)
![Tracks](https://img.shields.io/badge/Privacy%20Pools%20·%20Nym%20·%20Zama-7C5CFF)
![Tests](https://img.shields.io/badge/unit%20tests-66%2F66-2BD49A)
![Contracts](https://img.shields.io/badge/forge%20tests-6%2F6-2BD49A)
![Live](https://img.shields.io/badge/live-masque.verdiktlabs.site-2BD49A)

**Every dapp meets a stranger.** Masque is a BNB Chain browser-extension
wallet that gives every dapp its own fresh address, funds it privately
through Privacy Pools v2 so it cannot be linked to your main wallet, hides
your IP from every server through the Nym mixnet, and blocks drainer
signatures before you sign.

> **What it means for your money.** You connect to a malicious dapp. It sees
> one fresh address holding only the small balance you chose to fund it
> with. It never learns your main wallet, your other dapps' addresses, or
> your IP. The worst case is that stranger's balance, not your savings.

**Live now:** [masque.verdiktlabs.site](https://masque.verdiktlabs.site) ·
[Install](https://masque.verdiktlabs.site/install.html) ·
[Try the drainer demo](https://masque.verdiktlabs.site/arcade/) ·
[Proof ledger](docs/PROOF.md) · [Routing report](docs/ROUTING-REPORT.md)

Built by Verdikt Labs for the BNB Chain Privacy Hackathon (HackQuest),
Privacy Pools / Nym / Zama tracks. Plan: [docs/PLAN.md](docs/PLAN.md) ·
Decisions: [docs/DECISIONS.md](docs/DECISIONS.md) ·
Progress: [docs/PROGRESS.md](docs/PROGRESS.md)

<p align="center">
  <img src="docs/tier1-home.png" width="240" alt="Masque home" />
  <img src="docs/tier1-blocked.png" width="240" alt="Firewall blocks a drainer" />
  <img src="docs/tier3-privacy.png" width="240" alt="Privacy tab" />
</p>

### Who Masque is built for

Everyday BNB Chain users who try new dapps and cannot tell a drainer from a
swap until the signature prompt. Their issue: one wallet address is their
whole financial identity, every site they touch can profile it, and one
unlimited approval can empty it. Masque makes the safe behaviour the
default: a stranger per dapp, a capped balance, a firewall on every
signature, and no IP attached to any of it.

### What only Masque does

- **A stranger per dapp, enforced in code.** `accountsFor(origin)` is the
  only account list a dapp can ever receive. A test proves the main wallet
  and other strangers are never returned, and the provider is hidden from
  every site until you click "Use Masque here" on that site.
- **Private funding, not a public top-up.** Strangers are funded through
  Privacy Pools v2: main wallet deposits, 0xbow's association-set approval,
  then a relayed withdrawal into the stranger. The relayer pays the gas, so
  the stranger's first transaction has no link to the main wallet.
- **A signature firewall with simulation.** Every request is decoded before
  signing. Unlimited approvals, `eth_sign`, Permit/Permit2 unlimited
  grants, `setApprovalForAll`, EIP-7702 authorizations and non-BNB chain
  switches are blocked or escalated, with an exact-amount alternative.
  `eth_simulateV1` previews what would actually move.
- **Fail-closed networking.** All wallet traffic (RPC, ASP, relayer,
  circuit artifacts) goes through Nym `mixFetch` in an offscreen document.
  The extension CSP allows direct connections only to Nym hosts, so a
  direct request is not just discouraged, it is impossible. Tunnel down
  means blocked, never direct.
- **Stealth receiving and a confidential vault.** ERC-5564 stealth
  meta-addresses for one-time receiving addresses, and a Zama
  confidential-balance vault (ERC-7984) on BSC testnet.

### What the evidence shows

Each finding links to its data and to the check that re-reads it.

1. **A dapp only ever receives its own stranger.** Unit tests plus the
   tier-1 e2e connect assertion; a cross-origin iframe gets nothing.
   `extension/src/lib/strangers.test.ts`, `e2e/tier1.mjs`
2. **The drainer is blocked before signing.** The Lucky BNB Arcade test
   dapp's Claim flow requests an unlimited approval, then pulls the whole
   balance. Masque blocks it and offers exactly 10 instead.
   `docs/tier1-blocked.png`, `contracts/test/Arcade.t.sol` (6/6)
3. **The full Privacy Pools flow is proven on Sepolia** with 0xbow's live
   approval service, keystore registered on-chain, SDK 1.2.0 built from
   0xbow source and vendored. Three deposits (Dec 29) were ASP-approved
   (all 3 notes ACTIVE, Dec 31), then: relayed withdrawal of 0.00098 ETH
   to a fresh stranger, ragequit of 0.001 ETH back to the owner, and a
   relayed private transfer creating a 0.00098 ETH note for the stranger
   inside the pool. Tx links in [docs/PROOF.md](docs/PROOF.md).
4. **The same code passes a simulated deposit on BNB Chain mainnet**
   (`eth_call` only, never broadcast, block 142222148). No mainnet funds
   were spent. [docs/PROOF.md](docs/PROOF.md)
5. **Leak Guard fails closed.** Mixnet on plus tunnel down equals blocked
   requests and zero direct requests in e2e; the CSP test proves direct
   connections can only reach Nym hosts. `e2e/tier3.mjs`,
   [docs/ROUTING-REPORT.md](docs/ROUTING-REPORT.md)
6. **Stealth pay and announce are live on BSC testnet** against the
   canonical ERC-5564 announcer, and **a Zama shield landed** (USDCMock to
   cUSDCMock) with the confidential handle read back. Tx links in
   [docs/PROOF.md](docs/PROOF.md).
7. **Every live claim re-checks with no keys.** `node scripts/verify.mjs`
   re-reads the site, release zip, deployed contracts and proof
   transactions from public RPCs: **14 passed, 0 failed** (Dec 31, 2026).

### Every sponsor feature it uses

| Sponsor | Feature | What Masque does with it | Where |
| --- | --- | --- | --- |
| Privacy Pools v2 | SDK 1.2.0, vendored from 0xbow source (`sdk-1.2.0`) | Deposit, ASP approval, relayed withdrawal to a stranger, ragequit, private send | `extension/src/lib/pools.ts`, `vendor/@privacy-pools-v2/` |
| Privacy Pools v2 | Association set (ASP) | Notes wait for 0xbow approval before relayed withdrawal; UI shows the stage honestly | `extension/src/lib/pools.ts` |
| Privacy Pools v2 | Relayer | Relayer pays withdrawal gas; signer/processor read from `/v1/details` at runtime, never hand-copied | `extension/src/lib/pools.ts` |
| Privacy Pools v2 | Encrypted note storage | Note state AES-GCM encrypted at rest, chain-namespaced | `extension/src/lib/poolStorage.ts` |
| Privacy Pools v2 | Routed transport | ASP, relayer, RPC and circuit-artifact traffic all through mixFetch | `extension/src/lib/poolHttp.ts` |
| Nym | `mix-fetch@3.1.2` in an offscreen document | Every wallet request through the mixnet; blob worker proven under MV3 CSP | `extension/src/offscreen/main.ts` |
| Nym | Leak Guard CSP + WebSocket guard | Direct connections blocked by CSP; direct WebSockets blocked outside the tunnel host | `extension/manifest.json`, `extension/src/lib/wsGuard.ts` |
| Nym | Routing report | Exportable report: requests via mixnet, blocked, direct, exit IP, median latency | `extension/src/lib/report.ts`, options page |
| Zama | `@zama-fhe/sdk@3.10.0`, `bscTestnet` | Shield USDCMock into cUSDCMock (ERC-7984), read encrypted balance handle | `extension/src/lib/zama.ts` |
| BNB Chain | `eth_simulateV1`, EIP-7702 awareness | Firewall previews token movement; 7702 authorizations blocked | `extension/src/lib/simulate.ts`, `firewall.ts` |
| ERC-5564 | Canonical announcer on chain 97 | Stealth pay + announce live; meta-address receive and scan | `extension/src/lib/stealth.ts` |

### Measured

| What | Measured |
| --- | --- |
| Unit tests | **66/66** passing (14 test files) |
| Contract tests (Foundry) | **6/6** passing |
| E2E | Tier 1 (wallet, hidden-until-enabled, stranger connect, drainer blocked) and Tier 3 (fail-closed, zero direct) pass |
| No-keys live verification | **14/14** (`node scripts/verify.mjs`, Dec 31, 2026) |
| Privacy Pools Sepolia deposits | **3** landed Dec 29, 2026, 0.001 ETH each; ASP pending Dec 30 |
| BNB mainnet deposit simulation | `eth_call` ok at block 142222148, never broadcast |
| BSC testnet proofs | TestUSDT + Arcade deployed, stealth pay + announce, Zama shield, all Dec 29, 2026 |
| Release | v0.1.0 zip (14.3 MB) built by CI from the tagged commit, SHA-256 published |
| Seed encryption | AES-GCM 256, PBKDF2-HMAC-SHA256 600,000 iterations, or passkey PRF |

### Check it yourself in 90 seconds

```
node scripts/verify.mjs   # 14 live checks, no keys, nothing to install
npm install
npm test                  # 66 unit tests
npm run build             # dist/ is the unpacked extension
node e2e/tier1.mjs        # wallet, hidden-until-enabled, stranger, drainer blocked
node e2e/tier3.mjs        # Leak Guard fail-closed: blocked, zero direct
forge test --root contracts -vv   # 6/6
```

Or skip the build: download the zip from
[masque.verdiktlabs.site/install](https://masque.verdiktlabs.site/install.html),
unzip, `chrome://extensions` → Developer mode → Load unpacked. Create a
wallet, open the [arcade demo](https://masque.verdiktlabs.site/arcade/),
click the Masque toolbar icon, choose "Use Masque here", connect, and press
Claim. The firewall blocks the drainer. Masque is hidden from every site
until you enable it there, so that click is the front door.

### For the judges

| Judged on | Where to see it |
| --- | --- |
| **Privacy Pools integration** | Real Sepolia deposits with 0xbow's live ASP, SDK 1.2.0 vendored from source, relayer info read at runtime, encrypted note storage, mainnet deposit simulation. [docs/PROOF.md](docs/PROOF.md), `extension/src/lib/pools.ts` |
| **Nym integration** | mixFetch hosted in an offscreen document, all wallet traffic routed, CSP Leak Guard, WebSocket guard, exportable routing report. Live tunnel round-trip needs a normal Chrome; the fail-closed half is proven in e2e. [docs/ROUTING-REPORT.md](docs/ROUTING-REPORT.md) |
| **Zama integration** | Shield into a confidential ERC-7984 balance on BSC testnet, handle read back, tx in the proof ledger. `extension/src/lib/zama.ts` |
| **Usefulness** | Stranger per dapp plus funding cap means a drainer costs a capped balance, not the wallet. The arcade demo shows the exact attack and the block. |
| **Craft** | 66/66 unit tests, 6/6 contract tests, two e2e suites, CI on every push, judge-first docs: plan, decisions, progress, proof ledger, routing report. |

### Networks, honestly

Privacy Pools v2 has no BNB testnet deployment. The full flow is proven on Sepolia with 0xbow's live approval service; the same code passes a simulated deposit on BNB Chain mainnet. Everything else (strangers, firewall, stealth, Zama, test dapp) runs on BNB testnet.

No mainnet funds were spent building Masque. Mainnet evidence is simulation
only, and the README, landing and video script all say so in the same words.

### How it works

```
dapp ──connects──▶ Stranger #N (fresh address, capped by funding)
                        ▲ funded privately: main ─▶ Privacy Pools ─▶ relayed withdrawal
firewall ──decodes every signature, blocks unlimited approvals / eth_sign / 7702
network ──every wallet request through Nym mixFetch, CSP Leak Guard blocks direct
main wallet ──never returned to any dapp, ever (test-proven)
```

- **Keyring:** BIP-39 seed, AES-GCM encrypted at rest (PBKDF2 600k or
  passkey PRF). Main wallet `m/44'/60'/0'/0/0`, strangers on a separate
  branch, so a stranger key reveals nothing about the main wallet.
- **Provider:** EIP-1193 + EIP-6963, injected only after you enable Masque
  on a site. The background router trusts the message sender, never a
  claimed origin; cross-origin iframes get nothing.
- **Firewall:** decodes approve/transfer/setApprovalForAll, Permit and
  Permit2 typed data, `personal_sign`, chain switches; simulates with
  `eth_simulateV1` and escalates when the simulation shows a drain.
- **Network:** one Nym tunnel in an offscreen document. All strangers
  share one mixnet exit IP; per-stranger routes do not exist in mix-fetch
  and we do not claim them.

### Status and honest limits

All tiers are complete in code (Dec 29, 2026) and the testnet/Sepolia
proofs above are landed. Still pending, labelled as such in
[docs/PROOF.md](docs/PROOF.md): ASP approval then relayed withdrawal,
ragequit and private send; a live Nym tunnel round-trip in a normal Chrome
(the build VM's egress proxy kills the gateway websocket; fail-closed is
proven, the round-trip is not yet); demo video and X post.

- Dapps still see the stranger's own activity on their app.
- Timing and amount correlation is possible; the UI suggests round amounts
  and a delay before using funds.
- Privacy Pools withdrawals need 0xbow approval (the association set),
  which can take up to 7 days. Minimum relayable native deposit on BNB
  mainnet is 0.02 BNB.
- The mixnet hides your IP, not your on-chain data, and adds seconds of
  delay. The dapp website itself still loads from your IP.
- Max loss is a funding cap, not a smart-contract guarantee.
- Zama is BSC testnet only, with mainnet planned for Q1 2027.
- Stealth shared-secret hashing uses the 33-byte compressed encoding;
  cross-implementation ambiguity is documented in `docs/spikes/platform.md`.

### Repository

```
extension/    MV3 extension: popup, options, background, offscreen tunnel host
contracts/    TestUSDT + Arcade (the drainer demo), Foundry tests
testdapp/     Lucky BNB Arcade source
site/         landing, install, privacy, arcade (masque.verdiktlabs.site)
vendor/       Privacy Pools SDK 1.2.0, built from 0xbow source, licence kept
scripts/      verify.mjs (no-keys live checks), proof and scan scripts
e2e/          Playwright suites: tier1 wallet/firewall, tier3 Leak Guard
docs/         PLAN, DECISIONS, PROGRESS, PROOF, ROUTING-REPORT, spikes
```

## Licence

MIT. The vendored Privacy Pools SDK keeps its own licence in
`vendor/@privacy-pools-v2/`.
