<p align="center"><img src="extension/public/mark.svg" width="96" alt="Masque" /></p>

# Masque — every dapp meets a stranger

Masque is a BNB Chain browser-extension wallet that gives every dapp its own
fresh address (a "stranger"), funds each stranger privately through
**Privacy Pools v2** so it can't be linked to your main wallet, hides your IP
from every server through the **Nym mixnet**, and blocks drainer signatures
before you sign with a **signature firewall**. It also includes stealth
receiving and an optional **Zama** confidential-balance vault.

Built by Verdikt Labs for the BNB Chain Privacy Hackathon (HackQuest).
Submission deadline: Jan 14, 2027 (own), Jan 15, 2027 23:59 UTC (hard).

> Status: Tier 0 (scaffold + verification spikes) done Dec 29, 2026.
> This README grows with each tier; the judge-first version lands in Tier 6.
> Plan: [docs/PLAN.md](docs/PLAN.md) · Decisions: [docs/DECISIONS.md](docs/DECISIONS.md)
> · Progress: [docs/PROGRESS.md](docs/PROGRESS.md)

## How it works

```
dapp ──connects──▶ Stranger #N (fresh address, capped by funding)
                        ▲ funded privately: main ─▶ Privacy Pools ─▶ relayed withdrawal
firewall ──decodes every signature, blocks unlimited approvals / eth_sign / 7702
network ──every wallet request through Nym mixFetch, CSP Leak Guard blocks direct
main wallet ──never returned to any dapp, ever (test-proven)
```

## Try it (Tier 0)

```
npm install
npm run build     # dist/ is the unpacked extension
node e2e/tier0.mjs
```

In Chrome: `chrome://extensions` → Developer mode → Load unpacked → `dist/`.

Contracts: `forge test --root contracts -vv`

## Honest limits

- Dapps still see the stranger's own activity on their app.
- Timing and amount correlation is possible; the UI suggests round amounts
  and a delay before using funds.
- Privacy Pools withdrawals need 0xbow approval (the association set),
  which can take up to 7 days.
- The mixnet hides your IP, not your on-chain data, and adds seconds of
  delay. All strangers share one mixnet exit IP (one tunnel per wallet).
- The dapp website itself still loads from your IP.
- Max loss is a funding cap, not a smart-contract guarantee.
- Zama is BSC testnet only, with mainnet planned for Q1 2027.

## Licence

MIT
