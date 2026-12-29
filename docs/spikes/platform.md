# Masque platform VERIFY spikes — V1, V2, V3, V8, V11, V12 page check

Date checked: **2026-12-29** (Africa/Lagos; web pages and read-only RPC calls made that day).
Scope: official documentation research + read-only JSON-RPC calls only. No signups, no spending, no product code.
Plan/brief: `~/workspace/masque/docs/PLAN.md` §3; `~/workspace/masque-unzip/Masque-build-kit/MASQUE-BUILD-BRIEF.md` §0.

## Summary

| Spike | Verdict | Plan impact |
|---|---|---|
| V1 WebAuthn PRF in extension pages | **CONFIRMED viable, with provider/platform caveats** | Passkey unlock can be built, but password fallback + recovery backup stay mandatory. RP ID choice is an open decision. Still needs a real extension-page test on the demo device/profile. |
| V2 EIP-7702 on BSC / RPC names | **CONFIRMED BSC support; NOT FOUND any standard wallet RPC to sign an authorization** | Firewall must block `authorizationList` / type-4 txs / nonstandard auth-signing methods. Do not implement a dapp-facing authorization-signing RPC. |
| V3 BSC RPCs + `eth_simulateV1` | **CONFIRMED** on every official/public endpoint tested, mainnet and testnet | Real simulation is possible in the firewall. Caveat: BNB docs say `eth_getLogs` is disabled on listed mainnet public endpoints — log-heavy scanning needs another provider/strategy. |
| V8 ERC-5564 / ERC-6538 on BSC | **NOT FOUND in ScopeLift's official deployment list for BSC; CONFIRMED code exists at canonical addresses on BSC 56 and 97** | Tier 4 probably does not need to deploy its own announcer/registry, pending bytecode/interface verification. |
| V11 Zama BSC testnet | **CONFIRMED live on BSC testnet; SDK preset, relayer, Skills found; mock-token mapping verified by `eth_call`** | Optional Zama tier stays feasible. Risk: SDK `web()` WASM/Web Worker CSP interacts with Leak Guard + mixnet routing. |
| V12 HackQuest page vs brief §0 | **CONFIRMED deadline/tracks/prizes/four links; NOT FOUND written multi-track rule; track-detail deliverables NOT FOUND in fetched page** | Multi-track entry still unconfirmed — ask organizers before 2027-01-03, as planned. No contradiction with brief §0 found. |

Nothing below contradicts the brief outright. The items that change or sharpen the plan are listed per spike.

---

## V1 — WebAuthn PRF in Chrome extension pages

**Verdict: CONFIRMED viable, with caveats. Password fallback required.**

### RP ID / origin constraints

- Chrome extension pages can claim a unique WebAuthn RP ID matching their origin, of the form `chrome-extension://<id>`, even with no host permissions. This has been supported since long before M122.
- From Chrome M122, extension pages can also claim RP IDs for origins covered by their host permissions, following normal parent-domain / eTLD+1 rules.
  - Exceptions: an extension cannot claim another extension's unique RP ID, and cannot claim eTLD / public-suffix / single-component RP IDs.
  - `clientDataJSON.origin` remains the extension origin (`chrome-extension://<id>`), not the website origin.
- Source: Chrome announcement by Nina Satragno, 2023-12-13, W3C public-webauthn list — https://lists.w3.org/Archives/Public/public-webauthn/2023Dec/0078.html

Two RP ID options for Masque (decision still open):

1. **Extension-unique RP ID** `chrome-extension://<extension-id>` — no extra host permission, simplest for a local wallet-unlock credential. Downside: the passkey is tied to that extension ID; unpacked/dev ID changes, reinstall/store ID changes, or a different browser profile may break continuity.
2. **Website RP ID** (e.g. the Masque domain) claimed via matching `host_permissions` — credential could be portable across extension/site contexts, but adds host-permission justification/review surface and fails if the user disables site access. The RP host/domain is not yet decided.

### PRF mechanics

- PRF is the WebAuthn `prf` extension, backed by CTAP2 `hmac-secret` on supporting authenticators/providers.
- Registration: request `extensions: { prf: {} }`; check `getClientExtensionResults().prf.enabled === true`.
- Evaluation: during `navigator.credentials.get()`, pass a 32-byte salt in `extensions.prf.eval.first`; read the deterministic 32-byte output from `getClientExtensionResults().prf.results.first`.
- Some providers return PRF output at creation; others only on a later `get()`. Code must handle both and must not assume creation-time output.
- Require user verification; weak/preferred verification may cause PRF output to be omitted in some environments (secondary implementation reports).

### Platform / provider support (secondary source)

- Android / Google Password Manager: broad PRF support.
- macOS 15 / iCloud Keychain: works with Safari 18+, Chrome 132+, Firefox 139+.
- Windows Hello PRF arrived with Feb 2026 Windows 11 24H2/25H2 updates; Chrome 147 added PRF-on-create.
- Provider matters greatly: the same source reported PRF returned on ~99% of logins for Apple Passwords and Google Password Manager, 95% for 1Password, and none for Chrome's own Mac profile authenticator. Treat percentages as secondary, not official.
- Source: https://www.corbado.com/blog/passkeys-prf-webauthn

### Conclusion for the plan

- Passkey PRF unlock is viable in a Chrome extension page; feature-detect per credential/provider.
- **Password unlock remains mandatory fallback**, and recovery phrase / encrypted backup remains necessary — passkey/device/provider loss can still lock the seed.
- Docs research alone does not prove the demo device/profile returns PRF. A throwaway extension-page test on the actual demo Chrome/profile is still required in Tier 0/1.
- Decide the RP ID strategy before building the keyring; it affects credential portability and manifest permissions.

---

## V2 — EIP-7702: RPC method names, viem, BSC activation

**Verdict: CONFIRMED BSC support. NOT FOUND any standard wallet RPC for signing an authorization.**

### BSC activation

- BNB Chain Pascal hardfork included **BEP-441: Implement EIP-7702: Set EOA account code**.
  - BSC testnet Pascal: 2025-02-25 03:18 UTC
  - BSC mainnet Pascal: 2025-03-20 02:10 UTC
- Source: https://docs.bnbchain.org/announce/pascal-bsc/
- So EIP-7702 delegation is live on BSC mainnet (56) and BSC testnet (97). No contrary official evidence found.
- Note: BNB Chain "New L1" docs saying EIP-7702 is unsupported refer to a separate devnet/new L1, not BSC 56/97. Do not confuse them.

### Authorization-signing RPC names

- No standardized EIP-1193 / wallet RPC method was found for a dapp to ask a wallet to sign a standalone EIP-7702 authorization.
- Names such as `eth_signAuthorization` / `wallet_signAuthorization` were **NOT FOUND as standards**. Secondary/implementation sources explicitly say no standard RPC signs one and JSON-RPC wallets do not expose the primitive.

### viem support

- `walletClient.signAuthorization({ account, contractAddress, chainId?, nonce?, executor? })` returns a signed authorization usable in `sendTransaction({ authorizationList: [authorization], ... })` / `writeContract`.
- Only local accounts can sign; JSON-RPC accounts are rejected (`AccountTypeNotSupportedError`).
- Source: https://viem.sh/docs/eip7702/signAuthorization

### Conclusion for the plan

- The dapp-facing risk is `eth_sendTransaction` carrying `authorizationList`, type `0x04` (set-code) transaction fields, or any nonstandard authorization-signing method a dapp invents.
- Firewall should block by default:
  - any transaction with a non-empty `authorizationList`;
  - type-4 transactions;
  - unknown methods whose names/params indicate authorization/delegation signing (e.g. containing `signAuthorization`, `7702`, or authorization tuples).
- Do not implement a dapp-facing authorization-signing RPC — there is no standard to implement.

---

## V3 — BSC RPCs, chain IDs, `eth_simulateV1`

**Verdict: CONFIRMED. `eth_simulateV1` worked on every official/public BSC endpoint tested, mainnet and testnet.**

### Official docs

- BSC mainnet chain ID **56 / `0x38`**; BSC testnet chain ID **97 / `0x61`**.
- Mainnet RPCs listed in BNB Chain docs include:
  - `https://bsc-dataseed.bnbchain.org`
  - `https://bsc-dataseed.nariox.org`
  - `https://bsc-dataseed.defibit.io`
  - `https://bsc-dataseed.ninicoin.io`
  - `https://bsc.nodereal.io`
  - `https://bsc-dataseed-public.bnbchain.org`
  - `https://rpc-bnb.blockmachine.io`
- Testnet RPCs listed include:
  - `https://bsc-testnet-dataseed.bnbchain.org`
  - `https://bsc-testnet.bnbchain.org`
  - `https://bsc-prebsc-dataseed.bnbchain.org`
- Wallet configuration page also lists testnet `https://data-seed-prebsc-1-s1.bnbchain.org:8545` (chain 97, explorer https://testnet.bscscan.com/) and mainnet `https://bsc-dataseed.bnbchain.org` (chain 56, explorer https://bscscan.com/).
- Docs state a public-endpoint rate limit of **10K/5min**, and that **`eth_getLogs` is disabled on the listed mainnet endpoints**.
- Sources:
  - https://docs.bnbchain.org/llms-full.txt (full-docs text containing the JSON-RPC endpoint section)
  - https://docs.bnbchain.org/bnb-smart-chain/developers/wallet-configuration/

### Read-only RPC probe (2026-12-29)

Each endpoint received `eth_chainId`, `eth_blockNumber`, and `eth_simulateV1`. The simulation was a harmless zero-value call: from `0x0000000000000000000000000000000000000001` to `0x0000000000000000000000000000000000000002`, value `0x0`, data `0x`, `traceTransfers: true`, `validation: false`, block `"latest"`.

| Endpoint | `eth_chainId` | `eth_blockNumber` | `eth_simulateV1` |
|---|---|---|---|
| `https://bsc-dataseed.bnbchain.org` | `0x38` | `0x87950e6` | HTTP 200, result array, call status `0x1`, gasUsed `0x5244` |
| `https://bsc-dataseed-public.bnbchain.org` | `0x38` | `0x87950ec` | HTTP 200, status `0x1`, gasUsed `0x5244` |
| `https://bsc-testnet-dataseed.bnbchain.org` | `0x61` | `0x904909c` | HTTP 200, status `0x1`, gasUsed `0x5244` |
| `https://bsc-testnet.bnbchain.org` | `0x61` | `0x90490a2` | HTTP 200, status `0x1`, gasUsed `0x5244` |
| `https://data-seed-prebsc-1-s1.bnbchain.org:8545` | `0x61` | `0x90490ce` | HTTP 200, status `0x1`, gasUsed `0x5244` |

### Conclusion for the plan

- The firewall can use real `eth_simulateV1` on BSC mainnet/testnet public RPCs, at least for simple calls.
- Tier 1 still needs to test token-transfer/approval simulation and balance-change extraction; this spike only proved method availability and a basic success response.
- Through Nym in Tier 3, latency/rate limits may change; simulation failure must fall back to decoded-intent labelling, never fake simulation.
- **`eth_getLogs` disabled on listed mainnet public endpoints** matters for approval scanning and stealth announcement scanning: public mainnet RPC may not suffice for log-heavy features. Plan a provider/strategy for logs before Tier 4.

---

## V8 — ERC-5564 announcer / ERC-6538 registry on BSC

**Verdict: NOT FOUND in ScopeLift's official deployment list for BSC. CONFIRMED code exists at the canonical addresses on both BSC mainnet and testnet via read-only `eth_getCode`.**

### Official lists

- ScopeLift's repo describes itself as the canonical ERC-5564/ERC-6538 implementations. Canonical addresses:
  - `ERC5564Announcer`: `0x55649E01B5Df198D18D95b5cc5051630cfD45564`
  - `ERC6538Registry`: `0x6538E6bf4B0eBd30A8Ea093027Ac2422ce5d6538`
- ScopeLift's deployment table lists Ethereum mainnet, Arbitrum, Base, Gnosis, Optimism, Polygon, Scroll, Sepolia, Holešky, Arbitrum Sepolia, Base Sepolia, Optimism Sepolia. It does **not** list BNB Smart Chain mainnet or BSC testnet — do not claim ScopeLift officially lists BSC deployments.
- Source: https://raw.githubusercontent.com/ScopeLift/stealth-address-erc-contracts/main/README.md
- ERC-5564 itself defines the announcer singleton at `0x55649E01B5Df198D18D95b5cc5051630cfD45564`, deployed via the CREATE2 deterministic deployer.
- Source: https://eips.ethereum.org/EIPS/eip-5564
- Secondary only: BCloak docs say the registry and announcer are already deployed on BNB Chain at the canonical addresses — https://www.bcloak.fun/docs

### Read-only `eth_getCode` probe (2026-12-29)

| Chain / endpoint | Announcer `0x55649E01B5Df198D18D95b5cc5051630cfD45564` | Registry `0x6538E6bf4B0eBd30A8Ea093027Ac2422ce5d6538` |
|---|---|---|
| BSC mainnet `https://bsc-dataseed.bnbchain.org` | Code present, hex length 1420, prefix `0x608060405234801561001057600080fd5b506004` | Code present; bytecode snippet contains chain-id constant `0x38` |
| BSC testnet `https://bsc-testnet-dataseed.bnbchain.org` | Code present, hex length 1420, same prefix | Code present; bytecode snippet contains chain-id constant `0x61` |

### Conclusion for the plan

- Tier 4 probably does **not** need to deploy its own announcer/registry on BSC testnet; the canonical contracts appear live on both 56 and 97.
- Before relying on them, verify bytecode identity/interface and announcement-event behaviour (compare code hash with a canonical deployment; test announce/scan on testnet). `eth_getCode` presence alone does not prove verified source or the exact implementation.
- Interoperability warning (Ethereum Magicians discussion): ERC-5564 scheme-1 shared-secret hashing byte encoding is ambiguous across implementations — 33-byte compressed point vs 65-byte uncompressed point with `0x04` vs 64-byte `x || y`. The discussion claimed Privacy Pools v2 SDK uses the 65-byte variant, ScopeLift/stealth-receive the 33-byte variant, and the ERC PoC the 64-byte variant. Treat as a serious compatibility risk to verify in Tier 4, not settled fact.
  - Source: https://ethereum-magicians.org/t/erc-5564-stealth-addresses/10614?page=2

---

## V11 — Zama on BSC testnet

**Verdict: CONFIRMED live on BSC testnet. SDK, BSC testnet preset, relayer, and Zama Skills found. Mock-token address mapping verified by read-only `eth_call` on 2026-12-29.**

### Official announcement

- Zama blog, published 2026-12-15: "The Zama Protocol is live on BNB Smart Chain testnet today"; mainnet planned Q1 2027.
- Confidential tokens follow ERC-7984; balances/amounts encrypted; addresses, token contracts, and timing public. Holders can grant expiring/revocable read access.
- Hackathon: 2026-12-15 to 2027-01-15; Zama track rewards **10,000 USD paid in cUSDT**.
- Source: https://www.zama.org/post/zama-is-now-multichain-bringing-confidentiality-to-the-bnb-chain-ecosystem

### Registry and mock tokens (BSC testnet, chain 97)

Addresses taken from the official Zama blog's resource links, then verified onchain by read-only `eth_getCode` + `eth_call` `name()`/`symbol()`/`decimals()` against `https://bsc-testnet-dataseed.bnbchain.org` on 2026-12-29:

| Contract | Address | Onchain check |
|---|---|---|
| Confidential token registry | `0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43` | Code present (hex length 354, proxy-like prefix `0x6080604052600a600c565b005b60186014601a56`); `name()`/`symbol()`/`decimals()` revert, as expected for a registry proxy |
| USDCMock | `0xf468c93b4f9c5fc72698d0674b7c5c61ced124dc` | `name()` = "USD Coin (Mock)", `symbol()` = "USDCMock", `decimals()` = 6 |
| cUSDCMock | `0xbD875FBC6048461f703691793049Da082CeF9e78` | Code present (hex length 426, proxy-like); `name()` = "Confidential USDC (Mock)", `symbol()` = "cUSDCMock", `decimals()` = 6 |

Note the mapping: `0xf468…24dc` is the plain **USDCMock** and `0xbD875…9e78` is **cUSDCMock** — the reverse of an earlier unverified guess from link order. The `eth_call` results above are the authority.

Mainnet `eth_getCode` for all three addresses returned `0x` (no code), consistent with testnet-only deployment.

### Protocol contract addresses (official docs)

- Source: https://docs.zama.org/protocol/solidity-guides/foundry/reference/chains-and-rpc
- Built-in chains include `bnb_smart_chain` (chain ID 56) and `bnb_smart_chain_testnet` (chain ID 97).
- Relayers: testnet group `https://relayer.testnet.zama.org`; mainnet group `https://relayer.mainnet.zama.org`.
- BSC testnet FHEVM contracts:
  - `acl`: `0x9Adac873Ae2f737AF011f0778305Cff0B220ac36`
  - `fhevmExecutor`: `0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08`
  - `inputVerifier`: `0xDd378841F0125656b97818d9d371e1027Df4c424`
  - `kmsVerifier`: `0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB`
  - `protocolConfig`: `0xC320dd3d4e15D8E4c20dff42fE09Aa936A88b3ED`
  - `decryption`: `0x5D8BD78e2ea6bbE41f26dFe9fdaEAa349e077478`
  - `inputVerification`: `0x483b9dE06E4E4C7D35CCf5837A1668487406D955`
- The docs also list BSC mainnet protocol contracts, but the blog/hackathon position is testnet live, mainnet planned Q1 2027. Do not claim Zama vault mainnet readiness; the brief says BSC testnet only.

### SDK

- Source: https://docs.zama.org/protocol/sdk
- Packages: core/vanilla/Node `@zama-fhe/sdk`; React `@zama-fhe/react-sdk` (with `@zama-fhe/sdk` peer and `@tanstack/react-query`). Legacy relayer SDK is `@zama-fhe/relayer-sdk`; docs say the new SDK is the default.
- Imports: `createConfig` from `@zama-fhe/sdk/viem` or `@zama-fhe/sdk/ethers`; React/wagmi config from `@zama-fhe/react-sdk/wagmi`; browser relayer transport `web()` from `@zama-fhe/sdk/web`; chain presets from `@zama-fhe/sdk/chains`.
- BSC testnet preset: export name **`bscTestnet`**, chain ID 97, includes contract addresses, relayer URL, chain ID. The shared Zama testnet relayer needs no API key; leave `auth` unset for `bscTestnet`.
  - Source: https://raw.githubusercontent.com/zama-ai/sdk/main/docs/gitbook/src/guides/configuration.md
- SDK supports shield/unshield, confidential transfers, balance decryption, delegated decryption, and operator/viewer access concepts.
- **Extension/CSP risk:** `web()` runs FHE via bundled WASM in the browser, with encryption in a dedicated Web Worker by default. Zama docs say CSP needs `worker-src 'self' blob:` for the offload worker. This interacts with Masque's Leak Guard CSP and Nym routing: Zama relayer traffic must go through `mixFetch` from Tier 3 onward, and worker/WASM CSP must be designed carefully. Flagged as a plan risk if the Zama tier proceeds.

### Zama Skills for coding agents

- Official repo: https://github.com/zama-ai/skills — plugin id `zama-protocol`, marketplace `zama-skills`.
- Three skills: `zama-protocol` (FHEVM model, package choice, planning, deployed addresses), `zama-solidity` (encrypted Solidity, ERC-7984, Hardhat/Foundry), `zama-typescript` (`@zama-fhe/sdk`, React/viem/ethers/Node).
- Install options from the repo README:
  - Claude Code: `/plugin marketplace add zama-ai/skills`, then `/plugin install zama-protocol@zama-skills`
  - Any agent via skills CLI: `npx skills add zama-ai/skills` (or `--list`)
  - Codex: `codex plugin marketplace add zama-ai/skills`, then `/plugins`
  - Cursor: clone and generate rules with the repo script
  - Manual: clone `https://github.com/zama-ai/skills.git`, symlink `skills/zama-protocol`, `skills/zama-solidity`, `skills/zama-typescript` into `~/.agents/skills/`
- Not installed as part of this spike; identified only.

---

## V12 — HackQuest page vs brief §0

**Verdict: CONFIRMED deadline/tracks/prizes/four required links. NOT FOUND any written multi-track rule. Track-detail deliverables NOT FOUND in the fetched page. No CONTRADICTS BRIEF items.**

### HackQuest page

- URL: https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon
- Fetched text (page appears JS-rendered; fetch returned summary text only):
  - "Build privacy-first apps on BNB Chain"
  - Online **December 15, 2026 to January 15, 2027**
  - "Each partner track has its own challenge, entry requirements and builder resources."
  - Steps: choose a partner track, build/document an end-to-end entry, submit by the track deadline.
  - Every submission must include four links: project codebase, app website, X post introducing the product, video pitch — plus any requirements for the selected track.
- No written multi-track rule was present in the fetched text. Wording like "Choose a partner track", "selected track", and "your track's deadline" suggests one selected track per submission, but does **not** prove one project cannot be submitted to multiple tracks. Organizer confirmation is still required.

### Official BNB Chain blog corroboration

- Source: https://www.bnbchain.org/en/blog/introducing-the-bnb-chain-privacy-hackathon-with-65-000-in-base-prizes (published 2026-12-15)
- Nine tracks, **$65,000 base prizes**:
  - NEAR Intents — Confidential Intents — $10,000
  - Zama — Confidential Onchain Finance — $10,000
  - Shielded Labs × NoirWallet — Bringing ZEC to BNB Chain — $10,000
  - AnomaPay — Onchain Privacy Made Easy — $10,000
  - Nym — Network Privacy for Wallets, Apps and Agents — $10,000
  - Flap — Privacy-Powered Token Launches — $5,000
  - Fourmeme — Private Moves, Public Memes — $5,000
  - Privacy Pools — Private Payments, Swaps, and Yield — $2,500
  - Hinkal — Private Transactions on BNB Chain — $2,500
- Key dates (UTC): 2026-12-15 12:00 submissions open; 2026-12-22 10:00 kickoff/workshops/Zama office hours; **2027-01-15 23:59 submissions closed**; 2027-01-22 23:59 judging ends; finalist demos/winners after Jan 22, exact date TBA.
- Submission links: codebase, app website, X post, video pitch, by 2027-01-15 23:59 UTC.
- Judging: each entry evaluated against the criteria for its selected track on HackQuest.

### Comparison with brief §0

- Brief correctly states: Privacy Pools $2,500; Nym $10,000; Zama $10,000 up to 5 winners; four required links; hard deadline 2027-01-15 23:59 UTC; multi-track entry unconfirmed, ask organizers before 2027-01-03, and if only one track is allowed, choose Privacy Pools.
- Brief omits the other six tracks and the $65,000 total pool — narrower focus, not a contradiction.
- Zama's blog adds that its prize is paid in **cUSDT**, which the brief did not state.
- A secondary listing summary claimed a Zama split across up to five winners (3,500 / 2,500 / 2,000 / 1,000 / 1,000 cUSDT). **NOT FOUND** verified on HackQuest/BNB/Zama official pages in this spike.
- The brief's detailed track deliverables/judging percentages were **NOT FOUND** in the truncated HackQuest fetch:
  - Privacy Pools judging weights and SDK/write-up/video requirements
  - Nym four-part routing report requirements
  - Zama deployment/demo/docs/video/X-thread requirements
  - These may be correct and likely came from the full HackQuest track pages, but this spike did not retrieve them. Recorded as NOT FOUND, not CONTRADICTS BRIEF.
- Competitive context: HackQuest project search results showed many entries already submitted/visible by 2026-12-29, including Nym routing-report-heavy projects and Privacy Pools wallets. This does not change the rules, but raises the evidence bar for the routing report, live receipts, and honest limitations. Competitor claims/addresses were not copied into Masque docs as facts.

---

## What changes the plan (short list)

1. **V1:** Passkey PRF unlock is viable, but password fallback + recovery backup are non-negotiable, the RP ID strategy needs a decision, and a real extension-page PRF test on the demo device/profile is still owed.
2. **V2:** EIP-7702 is live on BSC 56/97 and there is no standard dapp RPC to sign an authorization — the firewall blocks `authorizationList` / type-4 / nonstandard auth methods by default.
3. **V3:** `eth_simulateV1` works on BSC mainnet/testnet public RPCs, so real simulation is in. But `eth_getLogs` is disabled on listed mainnet public endpoints — log scanning (approvals, stealth announcements) needs another provider/strategy.
4. **V8:** Canonical ERC-5564 announcer / ERC-6538 registry code already exists on BSC 56 and 97, so Tier 4 likely skips deploying its own — after bytecode/interface verification. Watch the scheme-1 shared-secret encoding ambiguity.
5. **V11:** Zama BSC testnet is live with `@zama-fhe/sdk`, a `bscTestnet` preset, keyless testnet relayer, and official agent Skills; registry/USDCMock/cUSDCMock addresses verified onchain (note: `0xf468…24dc` = USDCMock, `0xbD875…9e78` = cUSDCMock). Main risk is WASM/Web Worker CSP vs Leak Guard + mixnet routing.
6. **V12:** Deadline, nine tracks, prizes, and four links confirmed; multi-track rule still NOT FOUND — organizer question before 2027-01-03 stands. Brief §0 has no contradictions, only omissions (other tracks, cUSDT payout).
