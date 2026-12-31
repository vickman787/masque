# Decisions

Every decision and every VERIFY result, with source and date. Spike detail:
`docs/spikes/privacy-pools.md`, `docs/spikes/nym.md`, `docs/spikes/platform.md`
(all checked 2026-12-29 against official docs / package source / live RPC probes).

## 2026-12-29 — Plan approved, Masque first

Vickman approved `docs/PLAN.md` including Tier 0 VERIFY spikes, and chose
Masque over Parano1d for Jan 1–14. Design-gap resolutions in PLAN §4 stand
unless he changes them.

## Toolchain

- `@crxjs/vite-plugin` 3.0.0 (modified 2026-09-24, peer Vite ^3–^8) with
  Vite 8, React 19, viem 2.58. Verified on npm registry 2026-12-29.
- TypeScript pinned to 5.9.3: typescript-eslint 8.79 peer range is
  `>=4.8.4 <6.1.0`, so TS 7.1 breaks lint. Revisit when typescript-eslint
  supports TS 7.
- npm, not pnpm (pnpm not installed in the build VM). Node >= 22.
- Inter bundled locally via `@fontsource-variable/inter`. No Google Fonts
  call, per Leak Guard.
- Foundry for contracts; CI uses foundry-rs/foundry-toolchain.
- Playwright for extension e2e (persistent context + `--load-extension`).

## VERIFY results

### V1 Passkey PRF — CONFIRMED viable, fallback still mandatory
WebAuthn PRF works from extension pages; RP ID can be
`chrome-extension://<id>` with no host permission, or a website RP ID via
`host_permissions` (Chrome 122+). Provider support is uneven, so password
unlock + recovery backup stay mandatory. Still owed: a real PRF test in the
demo Chrome profile (Tier 1). RP ID strategy decision pending that test.

### V2 EIP-7702 — live on BSC, no standard signing RPC
7702 is active on BSC 56/97 (Pascal/BEP-441, mainnet 2025-03-20). No
standard wallet RPC exists to sign an authorization; viem
`signAuthorization` is local-account only. Firewall blocks type-4
transactions, `authorizationList`, and any nonstandard auth-signing method
by default.

### V3 eth_simulateV1 — CONFIRMED on BSC
Succeeded on all five official/public BSC endpoints probed (mainnet +
testnet); chain IDs 56/`0x38`, 97/`0x61` verified live. Caveat: BNB docs
say `eth_getLogs` is disabled on listed mainnet public endpoints
(10K/5min rate limit). Approval scanning and note discovery need another
RPC strategy — decide in Tier 1/2, document the provider used.

### V4/V5 Privacy Pools — GO, with corrections to the brief
- SDK is `@0xbow/privacy-pools-v2-sdk@1.1.0`. There is no 1.2.0; the brief
  was wrong. Exports: `.`, `/stealth`, `/batch-fee`.
- Built-in `DEPLOYMENTS` is Sepolia-only, `YIELD_DEPLOYMENTS` empty, as
  suspected. No official BSC testnet deployment exists (V5 NOT FOUND).
  Sepolia is the dev network; its relay is `relay()`-only, so batch,
  stealth-withdraw and yield can only be proven on BNB mainnet or a fork.
- BNB mainnet production deployment is real and officially documented
  (live 2026-09-01). Full address table in the spike file; pass as
  `config.deployment`, `aspUrl https://api-v2.0xbow.io`, relayer read from
  `/v1/details` at runtime. Do not pass a `bsc` chain object to
  `ViemRPCInteractor.create` (internal allowlist: Sepolia/Arbitrum/Base);
  builder path accepts chainId 56.
- Asset reality vs design: plain USDT is not shieldable on BNB; it enters
  as ppUSDT shares (min 10). Relayable native asset is BNB, min 0.02 BNB.
  No fixed denominations; arbitrary note values. p05's "$40 / $50" fields
  must map to real BNB/ppUSDT amounts or show "—".
- `registerKeystore()` (two main-wallet transactions, publishes viewing
  key) is required before any spend/ragequit, per chain. It goes in the
  exact-amount mainnet approval ask.
- ASP approval is "often within an hour, up to 7 days". Pre-deposited demo
  notes are mandatory, and Tier 2 starts deposits early.
- All v2 features exist in the API: private transfer, batch withdraw +
  batch-fee math, ragequit, ppUSDT yield sessions, payment requests,
  swaps/reshield.
- MV3 runtime: Groth16 via snarkjs + circomlibjs WASM; circuit artifacts
  are not bundled (27 circuits via IPFS manifest or custom loader) — bundle
  the subset we use or fetch through mixFetch. `withHttpClient` /
  `withRpcInteractor` are the Tier 3 routing injection points.

### V6 Note secrets — signature derivation, no mnemonic scheme
No mnemonic derivation in the SDK. `CryptoService.deriveKeysFromSignature`
(EIP-712 signature, two-stage HKDF) is the scheme; note secrets are random
with encrypted payloads, recovered by re-signing + `discoverNotes()`.
Protocol keys bind to the main wallet; strangers are recipients, not pool
accounts.

### V7/V8 Stealth — SDK implements ERC-5564; canonical contracts on BSC
`/stealth` implements ERC-5564 canonical (`0x0001`) and FluidKey
(`0xfffe`). No `st:bnb:` parsing, no ERC-6538 lookup, no log scanner in the
SDK. ScopeLift's table does not list BSC, but `eth_getCode` confirms code
at the canonical announcer `0x55649E01B5Df198D18D95b5cc5051630cfD45564`
and registry `0x6538E6bf4B0eBd30A8Ea093027Ac2422ce5d6538` on both 56 and
97, so Tier 4 likely deploys nothing. Pending: bytecode/interface
verification. Risks: shared-secret encoding variants (33/65/64-byte) and
canonical 65-byte hashing mean third-party stealth interop is not
guaranteed — honest-limits item.

### V9 Nym offscreen — right host, one likely blocker to test first
Offscreen document is the right host (`WORKERS` reason, no lifetime limit,
message passing), no SharedArrayBuffer/COOP-COEP needed, worker+WASM
inlined. But mix-tunnel starts its worker from a `blob:` object URL, Nym's
guide requires `worker-src 'self' blob:`, and MV3 `extension_pages` only
allows `'self'`/`'none'`/`'wasm-unsafe-eval'` for `worker-src`. As shipped
it may refuse to start in any extension page; the brief's always-open-page
fallback hits the same CSP and does not help. Workarounds ranked in the
spike: sandboxed iframe inside the offscreen document (own CSP, test
IndexedDB persistence), or a packaged-worker fork. No official Nym
MV3/offscreen guidance exists. **Decision: run the one-hour throwaway
mixFetch-in-offscreen test at the start of Tier 3 planning, before Tier 3
code — and if it fails both workarounds, tell Vickman the same day.**
Package pinned: `@nymproject/mix-fetch@3.1.2`, `mix-tunnel@0.3.7`.
CSP will need `connect-src 'self' https://validator.nymtech.net wss:`
(gateway hosts come from topology at runtime and cannot be enumerated, so
`wss:` stays broad: CSP blocks direct HTTPS fetch but permits direct
WebSockets — Leak Guard must wrap `WebSocket` too and the routing report
must name that limit).
Latency: setup 4–30s, first request several seconds, later RPC 0.6–2.6s,
~100 KB/s ceiling, ~18 MB browser chunk (dynamic-import in offscreen
only). After disconnect/failure the wasm is spent; recovery means
recreating the host document with a fail-closed UI state.

### V10 Route per stranger — CONTRADICTS BRIEF
One tunnel per page/process: one entry gateway, one IPR exit, one DNS
cache. `createMixFetch` creates no independent clients; a second setup
rejects. No client pool either. All strangers share one exit IP.
**Decision: p04/p12 copy changes to shared-exit honesty** ("own mixnet
route" / "separate route per stranger" must not ship as drawn), with
mitigations: cover traffic on, batching/jitter, no burst queries. The
routing report states the shared exit plainly.

### V11 Zama — CONFIRMED on BSC testnet
Live on BSC testnet only, mainnet Q1 2027, prize paid in cUSDT.
`@zama-fhe/sdk` with `bscTestnet` preset, keyless testnet relayer
`https://relayer.testnet.zama.org`, official agent Skills at
github.com/zama-ai/skills (load before Tier 5). Addresses verified by
`eth_call` 2026-12-29: registry `0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43`,
USDCMock `0xf468c93b4f9c5fc72698d0674b7c5c61ced124dc`,
cUSDCMock `0xbD875FBC6048461f703691793049Da082CeF9e78`.
Risk: SDK `web()` WASM/Web Worker needs `worker-src 'self' blob:` CSP —
same MV3 problem as Nym, interacts with Leak Guard.

### V12 HackQuest — brief §0 confirmed, multi-track still open
Deadline Jan 15, 2027 23:59 UTC, nine tracks / $65,000 (Privacy Pools
$2,500, Nym $10,000, Zama $10,000), four required links: all confirmed on
HackQuest + BNB blog. No written multi-track rule found. Vickman asks the
organizers before Jan 3 (draft in PLAN §5); answer recorded here when it
comes. Track-detail deliverables/judging weights were not retrievable from
the JS-rendered page — NOT FOUND, not contradicted; re-check in Tier 6.

## Design honesty decisions (from PLAN §4)

- Add a recovery-backup step 3 after p02 for both unlock methods.
- "Verified site" (p05) and site age (p08) only from a real source,
  otherwise omitted or "—".
- Approval expiry shown only for Permit2-style allowances; ERC-20
  approvals show amount and spender only.
- Dollar figures only from a real price source routed through mixFetch;
  until then token amounts and "—".
- Settings via gear in the top bar; Explore from the Strangers tab.
- "Sees your IP: No" copy must match Tier 3 reality (shared exit, V10).

## Open decisions

- BSC testnet BNB for the deployer `0x9d71a4d2c6e8C23B0C7894A79CF8F2063567a4Eb`
  (generated Dec 29 at Vickman's go, key in `.env` only, testnet only).
- Passkey RP ID strategy (extension ID vs website RP ID), after the
  demo-profile PRF test.
- RPC provider for `eth_getLogs`-dependent flows on BNB mainnet.
- Multi-track entry (organizers, before Jan 3).

## 2026-12-29 — Tier 1 injection permission

`host_permissions: http://*/*, https://*/*` added so "Use Masque here"
can inject the provider with `chrome.scripting`. This does not weaken
hidden-until-enabled: the manifest declares no `content_scripts`, so
nothing runs on any page, and no EIP-6963 announcement happens, until
the user clicks enable on that site (e2e-proven: `window.ethereum` is
undefined before enable). The alternative, `activeTab` alone, only
grants injection after a toolbar click and cannot be exercised or
verified in automated tests. Trade-off accepted and documented here;
the install-time permission warning is the cost.

CSP note (Tier 1): `extension_pages` CSP also binds the service worker,
so Tier 1–2 allow exactly the two official BSC RPC hosts in
`connect-src`. Tier 3 removes them and allows only the Nym hosts.

## 2026-12-29 — Nym blob-worker test: direct offscreen wins

Throwaway MV3 extension test (docs/spikes/nym.md addendum): mix-fetch
3.1.2's blob worker runs under `extension_pages` CSP in a direct
extension page — tunnel starts, keys load, gateway websocket opens, no
CSP violation. The sandboxed-iframe workaround fails on IndexedDB
(`Version cannot be zero`, unique origin). Tier 3 therefore hosts
mixFetch in the offscreen document directly. Full round-trip was
blocked only by the VM egress proxy closing the gateway websocket;
re-verify in Vickman's Chrome at Tier 3 start.

## SDK 1.2.0 vendored (Dec 29)
Sepolia deposit reverted on SDK 1.1.0 + staging deployment. Built
@privacy-pools-v2/core-sdk + evm-sdk 1.2.0 from
0xbow-io/privacy-pools-v2-monorepo branch sdk-1.2.0 (c06c4b9),
vendored under vendor/@privacy-pools-v2/ with their LICENSE.
Sepolia deployment from testing relayer /v1/details, each address
confirmed on-chain: entrypoint 0x3191ED61Bc961667f368600caf147F08CffA2559,
poolVault 0x4DECEef285a24CA05999870887C895042731D7cB,
keystore 0x5b8883a2F8339560d8ebFeaabf93Ce4e7056c4cA,
aspRegistry 0x836aCbf56832FD11492E4a4ba1BA40F6e361df66, block 10956341.
Deposit 0.001 ETH landed after eth_call ok. discoverNotes needs an
archive-capable Sepolia RPC (publicnode pruned history).

### Multi-track entry — resolved Dec 31, 2026
Vickman confirmed Dec 31, 2026: the HackQuest submission form allows
picking more than one track. Masque enters Privacy Pools, Nym and Zama
with the same codebase and demo. The Jan 3 organizer question is closed;
no need to ask.
