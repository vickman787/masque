# Masque — Build Plan

Status: **approved by Vickman Dec 29, 2026 — Masque first over Parano1d. Tier 0 started Dec 29.**
Source: `Masque-build-kit/MASQUE-BUILD-BRIEF.md`, every image in `design/`
(00, p01–p15, d01–d03), `design/screens.html`, and `brand/`
(logo board, mark.svg, mark-white.svg, app-icon.svg, icons, README).
Dates below are Lagos time (Africa/Lagos) unless marked UTC.
Today: Tue Dec 29, 2026. Own deadline: **Thu Jan 14, 2027, end of day Lagos**.
Hard deadline: **Fri Jan 15, 2027, 23:59 UTC = Sat Jan 16, 00:59 Lagos**.

---

## 1. My understanding of the product (5 lines)

1. Masque is a BNB Chain Chrome-extension wallet where every dapp connects to its own fresh address, a "stranger", and never sees the main wallet or any other stranger.
2. Each stranger is funded privately from main through Privacy Pools v2 (deposit, 0xbow approval, relayed ZK withdrawal), so funding creates no on-chain link and the stranger's balance is the honest max-loss cap.
3. A signature firewall decodes every signing request before it is signed, blocks unlimited approvals, blind `eth_sign` and 7702 delegation, and shows exactly what is exposed: that stranger only, main never.
4. Every wallet network request goes through the Nym mixnet via `mixFetch`, with a separate route per stranger, a CSP-based Leak Guard that makes direct connections fail in the browser, and a built-in privacy/routing report as proof.
5. Stealth receiving (ERC-5564) and an optional Zama confidential vault sit on top, and are cut first, in that order reversed (Zama, then stealth), if tiers 1–3 are at risk.

---

## 2. Tier plan (brief section 4, with my dates)

Strict order. A tier does not start until the previous one works end to end.
Each tier: tests first for the risky logic, small clear commits, and a demo
note in `docs/PROGRESS.md` (what works, how to try it, BscScan links, what's
left). Every decision goes in `docs/DECISIONS.md`.

One change from the brief, for your approval: **timeboxed VERIFY spikes run
inside Tier 0** (section 3). The brief's dates would only reveal a fatal
Privacy Pools, Nym-offscreen or Zama problem on Jan 8–12, when there is no
time left to react. Spikes are checks and throwaway test scripts, not tier
builds, so the tier order still holds.

| Tier | Scope | My dates | Done means (proof, not claims) |
|---|---|---|---|
| **0. Scaffold + spikes** | Repo, MV3 + React + Vite, theme tokens copied from `screens.html`, brand icons, CI (typecheck, lint, unit tests), Foundry `TestUSDT` + `Arcade`, test dapp page. All VERIFY spikes in section 3. | **Dec 30–31** | Extension loads unpacked and shows the themed shell; CI green; contracts deployed and verified on BSC testnet with BscScan links (needs testnet BNB from you, see section 5); every VERIFY item answered or explicitly parked with a fallback. |
| **1. Core** | Keyring + passkey/password unlock (p01–p02); main send/receive (p03, p10 public); strangers (p04–p05) with EIP-1193 + EIP-6963 provider, hidden-until-enabled; signature firewall (p07–p09) with decoding, blocks, revoke. Tests first: firewall fixtures, stranger isolation (`eth_accounts` per origin never returns main or another stranger), keyring encryption round-trip. | **Jan 1–4**, buffer Jan 5 | Playwright + unpacked extension: connect to test dapp, stranger created, Claim reward (unlimited approval) blocked, Safe swap (exact approval) passes. Screenshots matched against p01–p09. |
| **2. Private funding** | Privacy Pools on Sepolia first, then BNB mainnet tiny demo: fund a stranger (p06), private send (p10), ragequit, pre-deposited demo notes. Network switch BNB mainnet / Sepolia. | **Jan 5–7**, buffer Jan 8 | Sepolia end to end with explorer links: deposit, approval, relayed withdrawal into a stranger, private send, ragequit. Mainnet only after you approve the exact amount (section 5). Demo notes pre-deposited before recording because approval can lag. |
| **3. Network** | Offscreen `mixFetch`, every request through Nym, CSP Leak Guard, route per stranger, IP check, latency for 3+ real flows, privacy report page (d01) plus exported `docs/ROUTING-REPORT.md` + JSON. Tests first: Leak Guard wrapper, CSP present in built manifest, direct fetch refused. | **Jan 8–10** | Report generated from real traffic: flows listed mixnet vs clearnet with reasons, direct IP vs Nym exit IP, bypass attempt blocked, latency table measured both ways. Fail-closed when mixnet is down, no direct fallback. |
| **4. Receiving** | Stealth meta-address, announcement scanning, receive screen (p11), stealth send path in p10. | **Jan 11** | A real stealth payment to a one-time address is found by scanning and spendable without a visible top-up from main (route via pool/relayer). Explorer links in PROGRESS. |
| **5. Vault (optional)** | Zama on BSC testnet: wrap, encrypted balance, authorized decrypt, confidential send, unwrap, viewer access (p13). | **Jan 12, only if tiers 1–4 are done** | Live BSC testnet flow with contract addresses from Zama's official BNB docs, BscScan links, UI stating amounts are encrypted while addresses/timing stay public. |
| **6. Ship** | Explore (p14), settings (p15), landing site (d03) + test dapp at `masque.verdiktlabs.site`, README (judge-first, proof table), Privacy Pools write-up, Nym routing report, Zama docs if entered, video ≤ 3 min, X post. Judge review Jan 12, fixes, submit. | **Jan 12–14** | Submitted on HackQuest **Jan 14, end of day Lagos**, with codebase, website, X post and video links. Nothing submitted without you seeing the filled form first. |

### Cut triggers (tell you early, never cut tiers 1–3)

- Tier 1 not end to end by **Jan 5 noon** → Zama cut immediately, stealth on watch.
- Tier 2 not end to end on Sepolia by **Jan 7 end of day** → stealth cut; Jan 8 buffer goes to Tier 2 only.
- `mixFetch` not working in the offscreen document by **Jan 9 end of day** → switch to the documented fallback (networking from an always-open extension page), cut stealth and Zama, protect the routing report.
- Any tier forecast to miss its date by more than a day → I tell you the same day with a cut proposal, not at the deadline.
- Zama go/no-go is **Jan 11 evening**, based only on tiers 1–4 being demonstrably done.

### Capacity warning

This plan is 17 straight days with no slack day, and it overlaps work already
on your plate: Vaultline's deadline is tonight (Dec 29, 21:00 Lagos),
Relapse stays editable until Dec 31, 16:15, D3 check-ins run to Dec 31, Seal
the Rifts closes Jan 2, and the **Parano1d build window is Jan 1–14, the exact
same days as Masque tiers 1–6**. Both cannot get full days. I need your call
on priority before Tier 1 starts (section 5).

---

## 3. Every VERIFY item in the brief, and how I will check it

Rule for all of them: official docs or the package's own source first, then a
small test script. No guessed addresses, endpoints or package names. Every
result, including "the brief was wrong", lands in `docs/DECISIONS.md` with
the source link and date checked.

| # | VERIFY item (brief section) | How I will check it | When | If it fails |
|---|---|---|---|---|
| V1 | WebAuthn PRF works inside an extension page in current Chrome (§3.1) | Chrome/WebAuthn docs for PRF in extension contexts, then a throwaway extension page that creates a passkey with the PRF extension and derives a key twice (same output both times, different after re-registration). Tested in the Chrome you will demo with, not just docs. | Tier 0 spike, Dec 30 | Ship password unlock (PBKDF2/scrypt + AES-GCM), label passkey "next step" in UI and README. |
| V2 | EIP-7702 current method names and BSC support (§3.3) | EIP-7702 text, viem docs/source for authorization signing, BNB Chain docs/changelog for 7702 activation on chain 56 and 97. Fixture tests for a type-4 transaction and any authorization-signing RPC method found. | Tier 0 spike, Dec 30 | Block what exists: type-4 transactions and any authorization request the provider receives; document exactly what BSC does and does not support. |
| V3 | A BSC RPC supports `eth_simulateV1` (§3.3) | JSON-RPC test script against the official/public BSC mainnet and testnet RPCs from BNB Chain docs: one `eth_simulateV1` call each, record the exact response or error. | Tier 0 spike, Dec 30 | Fallback per brief: `eth_call` + `estimateGas`, revert check, decoded intent, labelled "decoded, not simulated". Never claim a simulation that did not run. |
| V4 | Privacy Pools SDK deployments: built-in list may be Sepolia-only; BNB mainnet contract addresses must come from 0xbow's official docs/repo (§3.4) | Read `@0xbow/privacy-pools-v2-sdk` package source on npm (its deployments/config exports) and 0xbow's official docs and GitHub repo for BNB Chain mainnet addresses, assets and denominations. Cross-check any address on BscScan (contract name, verified source) before use. | Tier 0 spike, Dec 30–31 | If there is no official BNB mainnet deployment, stop and ask you before proceeding. That changes the main track story, so it is your call, not a workaround I invent. |
| V5 | Privacy Pools has no official BSC testnet deployment; Sepolia is the canonical dev network (§3.4) | Same sources as V4: SDK deployments list plus 0xbow docs network list. Record the full supported-network list in DECISIONS. | Tier 0 spike, Dec 30–31 | If a BSC testnet deployment does exist officially, prefer it for development and tell you; mainnet demo plan unchanged. |
| V6 | SDK recovery-phrase derivation for note secrets, if it offers one (§3.4) | SDK README, type definitions and source for seed/recovery derivation exports; test script deriving the same note secret twice from a test phrase. | Tier 0 spike, Dec 31 | Derive note secrets from our own seed with a documented path, encrypted at rest with the keyring; never store them in plaintext. |
| V7 | SDK `/stealth` export exists and implements ERC-5564 (§3.5) | SDK package exports map and source for a `/stealth` entry; check its scheme against ERC-5564 (meta-address format, announcement, view-tag). Test script: generate meta-address, derive a one-time address, recover it by scanning. | Tier 0 spike, Dec 31 | Implement ERC-5564/6538 ourselves per brief; it just stops counting as an SDK v2 feature. |
| V8 | Canonical ERC-5564 announcer / ERC-6538 registry on BSC testnet (and mainnet) (§3.5) | ERC-5564 and ERC-6538 deployment lists, then BscScan check of any listed BSC address (verified source, announcer events present). | Tier 0 spike, Dec 31 | Deploy our own announcer/registry on BSC testnet in Tier 4, verify on BscScan, and say plainly in the README that they are ours. |
| V9 | `mixFetch` hosted in an MV3 offscreen document works: WASM, workers, WebSocket to gateway (§3.6) | Nym docs (mix-fetch, smolmix, integration and routing-verification guide, browser routing checks), `@nymproject/mix-fetch` package source, Chrome offscreen-document docs. Then a throwaway MV3 extension: offscreen document loads mixFetch, one real request to an IP-echo service returns a Nym exit IP, background reaches it by message. | Tier 0 spike, Dec 31. This is the single riskiest item in the build. | Fallback per brief: all networking from an always-open extension page, documented in DECISIONS and the routing report. If neither works, stop and ask you before Tier 3, because the Nym track depends on it. |
| V10 | Several `createMixFetch` instances can coexist, one route per stranger (§3.6) | mix-fetch docs/API source for instance/session semantics, then extend the V9 spike: two instances, interleaved requests, check exit IPs and that neither instance's traffic leaks into the other. | Tier 0 spike, Dec 31 (with V9) | Small pool of clients assigned by stranger, stated honestly in UI and report ("separate route per stranger" copy changes to match reality). |
| V11 | Zama BSC testnet: ERC-7984 confidential token registry, cUSDCMock and USDCMock addresses from Zama's BNB docs (§3.7) | Zama's official BNB/BSC docs and the Zama Skills for coding agents (load them before any Zama code); cross-check addresses on BscScan testnet. Also confirm the SDK package name and relayer endpoint from the same docs. | Tier 0 spike, Dec 31 (docs only, no build) | Zama is cut first anyway; if addresses/SDK cannot be confirmed from official docs, Tier 5 does not start and the time goes to Tier 6 polish. |
| V12 | HackQuest: one project entering several tracks (Privacy Pools + Nym + Zama) (§0, "before Jan 3, the human must ask") | This one is yours to ask (draft message in section 5). I record the answer in DECISIONS. Meanwhile I check the HackQuest page for any written multi-track rule. | You ask by Jan 3; I check the page Dec 30 | If only one track: submit to Privacy Pools, per brief. Nym report and Zama work still ship in the repo, they just are not entered. |

### Implicit unknowns I will verify the same way (not marked VERIFY, still not guessed)

- HackQuest deadline, track prizes and deliverables as listed on the official page today, since the brief's numbers must match the live page.
- `@crxjs/vite-plugin` current maintenance and MV3 support versus a hand-rolled Vite multi-entry build; pick after checking the package and its recent releases.
- Chrome MV3 facts the design depends on: `content_security_policy.extension_pages` syntax and what it does not cover (service worker), `wasm-unsafe-eval` need for mixFetch/Privacy Pools proving, offscreen document limits (one at a time, lifetime, reasons), programmatic injection via `activeTab`/`scripting` for hidden-until-enabled, EIP-6963 icon requirements.
- The consented direct IP check conflicts with a static CSP that blocks direct connections. Options to test in Tier 0: run the direct half from the landing/test-dapp page (clearnet page you open deliberately) and the mixnet half from the extension, or another Chrome-supported route. The report must show both IPs honestly either way.
- Privacy Pools v2 feature list actually in the SDK (private transfer, batch fees, ppUSDT yield, ragequit), ASP and relayer endpoints, fees, minimum/denomination sizes, expected approval time. The p05 "$40 fund / $50 max loss" fields only work if pool denominations and a price source support them; otherwise amounts are entered in BNB/token terms and dollars show "—".
- Nym gateway/directory hosts that CSP must allow, and the exact clearnet exception list for the routing report.
- Price source for dollar figures (home total, max loss, exposed amount), routed through mixFetch; until it answers, dollars show "—" and token amounts show as themselves.
- BSC RPC endpoints (56/97), testnet faucet route, BscScan verification route for Foundry.
- Inter font bundling (local files, licence) so no Google Fonts call ever happens.
- `masque.verdiktlabs.site` hosting/DNS route and the public repo name, both your call (section 5).

---

## 4. Design notes from reading every screen

`screens.html` is the source of truth; PNGs match it. Popup is 360×600,
dark navy `#0E0B2B`, cards `#17133D`, line `#2C2566`, violet gradient
`#5B2EFF → #9B6BFF`, green `#2BD49A`, red `#FF5C72`, amber `#FFB547`, Inter,
mono for addresses. Brand mark is the M-mask; extension icons from `brand/`.
All numbers/addresses in the designs are sample data and will be replaced by
real wallet data or "—".

Gaps and conflicts I found, with my proposed resolution for your OK:

1. **No recovery-backup screen.** p02 says passkey means "no seed phrase to steal", but the seed still exists and a lost device would lose the wallet. Proposal: add a step 3 backup screen (recovery phrase shown once, or encrypted export) for both unlock methods, styled from p02. The "Step 2 of 3" pill implies a step 3 exists.
2. **"Verified site" pill (p05) and "Registered 3 days ago" (p08)** have no data source in the brief. Proposal: show them only from a real source (allow-list we maintain for known dapps; domain age only if an API is verified), otherwise omit or show "—". Never invent.
3. **Approval "expires in 6 days" (p04, p09)** is not true for ERC-20 approvals, which do not expire. Proposal: show expiry only for Permit2-style allowances that really expire; ERC-20 approvals show amount and spender only.
4. **Dollar amounts everywhere** (home total, max loss, exposed) depend on the price source above. Until prices load, show token amounts and "—" for dollars.
5. **Explore (p14) and Settings (p15) have no entry point** in the 4-tab nav (Home, Strangers, Firewall, Privacy), and p14 highlights Strangers. Proposal: gear icon in the top bar opens Settings; Explore opens from the Strangers tab. Say the word if you want a different route.
6. **Stranger numbers in designs are illustrative** (#7 PancakeSwap, #3 Venus, #9 Four.meme). Real numbering comes from the registry index in creation order.
7. **"Sees your IP: No · own mixnet route" (p04)** is only true once Tier 3 lands and V10 passes. Before that, and if V10 falls back to a client pool, the copy must match reality.
8. **Hidden-until-enabled UX:** judges must click the toolbar icon and choose "Use Masque here" on each site, including our own test dapp and PancakeSwap. That is the fingerprinting defence working as designed, but the README, landing page and video must teach that click explicitly or judges will think the wallet does not connect.

---

## 5. What I need from you

**Before Tier 0 (with your OK on this plan):**

1. **Priority call:** Masque Jan 1–14 overlaps the Parano1d build window exactly. Masque first, Parano1d first, or a split you define? My recommendation: Masque first, because tiers 1–3 are a chain that cannot pause, and Parano1d's form only needs real app details after its build.
2. **Approve the Tier 0 VERIFY spikes** running alongside the scaffold (section 2). Without them, fatal unknowns surface a week too late.
3. **Repo:** create public `vickman787/masque` now, or build locally and publish at Tier 6? My recommendation: create it now, public, small commits from Tier 0; judges reward visible history. I will not push anything until you say so.
4. **Testnet deployer:** Tier 0 deploys `TestUSDT` + `Arcade` to BSC testnet. I need a deployer wallet funded with testnet BNB (faucet) or an address you fund. Keys go in `.env` only, never the repo, `.env.example` committed.
5. **Design resolutions** in section 4 (backup screen, verified-site/site-age honesty, approval expiry, Explore/Settings entry points). OK as proposed, or tell me what to change.

**Resolved Dec 31, 2026:** submission form allows more than one track; Masque enters Privacy Pools, Nym and Zama. Original draft, no longer needed:

> Hi, quick question on the BNB Privacy Hackathon: can one project be entered in more than one track (for example Privacy Pools and Nym) with the same codebase and demo, or must each project pick a single track? Thanks.

**Later, always with exact amounts first:** any BNB mainnet spend for the Tier 2 tiny demo (deposit plus fees; brief notes other teams used about 0.02 BNB deposits). I will state the exact amount and destination and wait for your yes. Sepolia development needs Sepolia test ETH for the main wallet; I will tell you the address and amount when Tier 2 starts.

**Standing rules I will follow without re-asking:** no secrets in the repo; never return the main wallet or another stranger's address to a dapp, with a test proving it; all network requests through `mixFetch` once Tier 3 starts, CSP blocking direct connections; real data only, "—" when unknown; early warning plus a cut proposal (Zama first, then stealth) if any tier is at risk; nothing submitted, pushed or posted without your approval on the actual content.

---

## 6. First step after your OK

Tier 0, Dec 30: scaffold plus the Dec 30 spikes (V1, V2, V3, V4/V5, V12 page
check), then a short report of spike results before any Tier 1 code. If a
spike kills a track assumption, you hear it that day with options.
