# Spike V4–V7: Privacy Pools v2 SDK, BNB deployment, seed derivation, stealth

Checked: **2026-12-29** (Lagos). Research only. No product code, no spending, no signups.
Method: npm registry metadata + tarball inspection of the exact published package
(unpacked and installed in `/tmp` only), type definitions read from that tarball,
and 0xbow's official docs at docs.privacypools.com. Every address below is copied
from one of those sources and quoted with it. Nothing is guessed.

Verdict up front: **Tier 2 is a GO, with four material corrections to the brief.**
BNB Chain mainnet has a real production deployment with official addresses, so
the main-track story holds. But: (1) the SDK is at **1.1.0**, not 1.2.0;
(2) a **keystore registration** step (two transactions from the main wallet)
sits in front of every spend and is missing from the brief's flow;
(3) plain **USDT is not a pool asset on BNB** — it enters as ppUSDT yield
shares, and the relayable native asset is BNB with a **0.02 BNB minimum**;
(4) ASP approval is "often within an hour, **up to 7 days**", so pre-depositing
demo notes is not a nice-to-have, it is the only way the demo works.

---

## V4. SDK package, deployments, BNB mainnet config

### Package identity — CONFIRMED, one CONTRADICTS BRIEF

- Latest published version is **`@0xbow/privacy-pools-v2-sdk@1.1.0`**
  (published 2026-11-20). Full version list: `0.0.0-stage`, `1.0.0`, `1.0.1`,
  `1.0.2`, `1.1.0`. There is **no 1.2.0 on npm** — CONTRADICTS BRIEF §3.4
  ("seen at 1.1.0 / 1.2.0"). The 1.2.0 seen in other entries is most likely the
  relayer's version, not the SDK's. Pin `1.1.0` exactly.
- Source: https://registry.npmjs.org/@0xbow%2Fprivacy-pools-v2-sdk
  (dist-tags, versions, time), checked 2026-12-29.
- Repository: `git+https://github.com/0xbow-io/privacy-pools-v2-monorepo.git`,
  directory `packages/evm-sdk`. MIT licence; runtime deps include GPL-3.0
  `snarkjs` and `circomlibjs` (README licence note — matters for repo credits).
- The package is `@privacy-pools-v2/evm-sdk` with `@privacy-pools-v2/core-sdk`
  inlined. Docs still import `@privacy-pools-v2/sdk`; the README gives an npm
  alias for that name. Use the real published name in Masque.

### Exports map — CONFIRMED

From `package.json` in the 1.1.0 tarball, exactly three entry points, each
ESM + CJS + types:

| Import | Contents |
|---|---|
| `@0xbow/privacy-pools-v2-sdk` | Everything: core + EVM adapters, `PoolSessionBuilder`, `createEvmPoolSession`, services, ABIs, constants |
| `@0xbow/privacy-pools-v2-sdk/stealth` | Stealth derivation/scanning (see V7) |
| `@0xbow/privacy-pools-v2-sdk/batch-fee` | `computeBatchFees`, `computeBatchItemFee`, `MAX_BATCH` (= 10). No crypto deps |

Unpacked size 9,844,715 bytes (npm `dist.unpackedSize`); `dist/index.js` is
972 KB before bundling/tree-shaking, plus dependencies (viem pinned `2.45.3`,
snarkjs `0.7.5`, circomlibjs `0.1.7`, @noble/*, zod, pino, @zk-kit/lean-imt,
@ethereumjs/rlp, multiformats). Installing the tarball in /tmp pulled 164
packages, 223 MB of node_modules — that is the full dev tree, not a bundle
size, but budget for a large extension bundle and measure at Tier 0.

### Built-in deployments — CONFIRMED Sepolia-only

README (tarball): "`DEPLOYMENTS` (the built-in fallback for `deployment`)
only lists Sepolia, and `YIELD_DEPLOYMENTS` is empty. On every other chain,
pass `deployment` explicitly."

Verified by importing the installed package and printing the constants:

```json
DEPLOYMENTS = {
  "11155111": {
    "poolAddress":        "0x09b94d3127019298757A6ceeB7911922085f7C01",
    "entrypointAddress":  "0xEB3e3961008952348445513e418ad6F43C23ca9a",
    "keystoreAddress":    "0x6d264aCb9C3A7A3105c29470AfE2F5F1EC203C73",
    "aspRegistryAddress": "0x35D29EFDCf067599ab4A53cf40229477f0b1cA9c",
    "relaySwapsAddress":  "0x0000000000000000000000000000000000000000"
  }
}
YIELD_DEPLOYMENTS = {}
```

The type definition adds: "Sepolia entry is the V9 deployment (proxy
addresses). Source of truth: `sepolia-deployment-v9.md` at the repo root.
**Mainnet is not yet deployed**" — that last sentence is stale relative to the
docs below (production went live 2026-09-01, SDK 1.1.0 shipped 2026-11-20),
which is exactly why addresses must come from the deployment docs, not the SDK.

Internal chain allowlist: `SUPPORTED_CHAIN_IDS = {11155111 Sepolia, 42161
Arbitrum, 8453 Base}` in the bundle. It only gates
`ViemRPCInteractor.create({chain})` when a viem chain object is passed.
`PoolSessionBuilder` itself constructs the RPC interactor from `rpcUrl` alone
(no chain object), and its config schema accepts any positive `chainId` with
an explicit `deployment`. So **chainId 56 works through the builder path**;
do not pass a `bsc` chain object to `ViemRPCInteractor.create`, it will throw
`InvalidChain`. (Minor SDK bug: `SUPPORTED_CHAIN_IDS` is declared in
`index.d.ts` exports but is `undefined` at runtime — do not import it.)

### BNB Chain mainnet deployment — CONFIRMED (official docs)

Source: https://docs.privacypools.com/deployments/bnb and
https://docs.privacypools.com/deployments (crawled 2026-12-29; page source
note: "read live from chain and from the production ASP and relayer on
2026-09-22; pinned in the 0xbow frontend's `config/prod-deployments.ts`").

"BNB Chain (chainId 56) is a production deployment of Privacy Pools v2, served
by the production ASP and relayer. The core contracts went live on 2026-09-01
(Keystore at block 119401440; the ASP indexes the pool from block 119614738)."

| Contract | Address (BNB Chain, chainId 56) |
|---|---|
| PoolVault (UUPS proxy) | `0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed` |
| PoolVault implementation | `0x5f89cd5c3610c2ad870b1b33126d209fecdb69c7` |
| Entrypoint | `0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3` |
| Keystore | `0x6E463391c79b7e1A88eF26E0B023f9A6C9938a71` |
| ASPRegistry | `0x259C0BEa1d783c202509BD3b2688d23b8AEf58B0` |
| AccessRouter | `0x40a6bC296D87f71Ab31Ca3Bfb50513441fBD5160` |
| PrivacyPoolRelay (processor) | `0x01a8Fa4dbb60187aD8d3c3d08E7Fb8C14198A461` |
| RelaySwaps | `0xd0395c08DD8eA7671a7A65bDca8E473e8E8260a8` |
| Deposit verifier | `0x49Ab3f48Ff9fa603EE81E5f28eB4214798E29862` |
| Ragequit verifier | `0x687059Fc9C2488f333e06aa72CBea7E4b1D05B57` |
| Transact verifiers | 5×5 grid, `transact_1x1` `0x1C838Ca4BB05838907E99A3e328e14d87a6859c1` … `transact_5x5` `0x20D183F61B7a0A0c502d136149a827C811750272` |

Same core set on Ethereum mainnet and Citrea (deterministic deployment).
PrivacyPoolRelay on BNB is the full relay: "`MAX_BATCH()` 10, canonical
`ANNOUNCER()`), so batch, stealth, and register-and-relay withdrawals are
available" (docs, BNB page). Parameters: `rootHistorySize` 16,
`maxStateTreeSize` 2^22, `keystoreRootLiveness` 1200 s, `maxKeystoreTreeSize`
2^18, not paused at time of writing (2026-09-22 read).

Caveat from the same docs: the monorepo's `ChainDeploymentRegistry` does not
record these production addresses; do not use deploy-script registries as a
source. Also: "SDK, circuits, deployed verifiers, and deployment addresses
must all match. Mixing sets produces invalid proofs." And one third-party
hackathon entry claims the live `PoolVault.depositVerifier()` differs from
the docs address — unverified by me; **read verifier/asset config live from
chain before the mainnet demo** rather than trusting the page blindly.

### Config needed for BNB mainnet — CONFIRMED

From `PoolSessionBuilderConfig` / `PoolSessionSimpleConfig` type definitions
plus the BNB docs page ("Pass the addresses above as `config.deployment`,
point `aspUrl` at the production ASP, and take relayer, processor, and yield
addresses from the production relayer's `/v1/details`, which lists this chain
as `bsc`"):

- `chainId: 56`, `rpcUrl`, `ownerAddress` (main wallet), `protocolKeys`
  (see V6), `walletInteractor: {type:"viem", walletClient}` or
  `{type:"EIP1193", provider}`.
- `deployment: {poolAddress, entrypointAddress, keystoreAddress,
  aspRegistryAddress, relaySwapsAddress}` — the type requires all five
  including `relaySwapsAddress` (use the RelaySwaps address above; Sepolia's
  built-in entry uses the zero address). Note the runtime zod schema for
  `deployment` only lists the first four fields.
- `deploymentBlock`: set to the Keystore block `119401440` (hex) or the ASP
  index block `119614738` to avoid scanning from block 0.
- `aspUrl: "https://api-v2.0xbow.io"` (production ASP, deployments page).
  Optional `aspPublicKey` (below); otherwise fetched on first use.
- `relayers: [{url, name, chainId: 56, chainType: "evm", status: "active",
  address, processorAddress}]` — `RelayerInfo` shape from type definitions.
  Production relayer base URL and signer are in the ASP/relayer section below;
  docs instruct reading `/v1/details` at runtime and feeding it via
  `.withRelayerDetails(details)`, which derives RelaySwaps and yield
  deployments from the relayer's own answer.
- Circuit artifacts: exactly one of `circuitArtifactsDir` (Node fs — not
  usable in an extension), `circuitGatewayUrls` + `circuitManifest` (pass
  `DEFAULT_CIRCUIT_MANIFEST` explicitly; no silent default), or a
  `.withCircuitArtifacts(customLoader)` override. For Masque this is either
  IPFS fetch through mixFetch or a bundled-artifacts loader (runtime section).
- Storage: `persistentStorage: {type:"local"}` is `window.localStorage`;
  `{type:"file"}` is Node-only; `{type:"memory"}` is ephemeral. An extension
  should supply `.withStorageService(...)` backed by `chrome.storage`, wrapped
  in the SDK's `EncryptedStorageService` if wanted.
- Yield (ppUSDT): `.withYieldDeployment(yieldDeployment)` or derive from
  relayer details via `yieldDeploymentsFromDetails(details)`. The
  `YieldDeployment` type's fields are named for ppUSDC (`ppUSDC`,
  `ppUSDCDecimals`) even when the share is ppUSDT.

### Assets, minimums, denominations on BNB — CONFIRMED, CONTRADICTS BRIEF design assumption

Docs BNB page, values read 2026-09-22, "read the live configuration with
`Entrypoint.assets(asset)` before quoting". Vetting fee 0 bps on every
enabled asset. Stablecoins on BNB have 18 decimals.

| Asset | Address | Enabled | minAmount | maxRelayFee |
|---|---|---|---|---|
| Native BNB (placeholder) | `0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee` | Yes | **0.02 BNB** | 2 BNB |
| ppUSDT (yield share) | `0x6C17bE9c864254CA4b2d36223f31AdE94B4d64c2` | Yes | 10 shares | 1200 shares |
| FDUSD | `0xc5f0f7b66764F6ec8C8Dff7BA683102295E16409` | Entrypoint yes, **not listed by production relayer** | 10 FDUSD | 1200 FDUSD |
| USDT | `0x55d398326f99059fF775485246999027B3197955` | **No** as plain pool asset; enters as ppUSDT via PPRouter | — | — |

Yield deployment: ppUSDT over Aave v3 aBnbUSDT
`0xa9251ca9DE909CB71783723713B21E4233fbf1B1`, router (PPRouter)
`0x9929Ad2Edc2E0B5D59C3f5b2910812D0c8b84E16`, zap
`0xc0FBB5D5936a6f089C1B30Ff0Fd0BEAd27b9F766`, underlying USDT 18 decimals,
`feeBps` 2000 (20% of yield). "The router is the relayer's only
`allowed_processors` entry on this chain."

Denominations: **none fixed.** Notes carry arbitrary values; deposit
`value` is any amount ≥ `minAmount`, and transact circuits are a 1–5 × 1–5
input/output grid (`transact_1x1` … `transact_5x5`, `MAX_INPUTS`/`MAX_OUTPUTS`
5). So p05's "$40 fund / $50 max loss" is a UI choice, not a pool
denomination — but the fundable asset for a stranger is **BNB (min 0.02)** or
ppUSDT shares (min 10), not plain USDT. The design's dollar fields need a
price source and must respect those minimums.

### ASP + relayer endpoints, fees, approval — CONFIRMED

- Production ASP base: `https://api-v2.0xbow.io` (deployments page).
  ASP X25519 public key:
  `0x3f651e2321b9b78c3690064b025b610942cbf755e28d44726378cf853cfd8f34`,
  served at `/public-key` (BNB page). An association-set root is published on
  BNB, "so attested notes are spendable" (2026-09-22 read).
- Dev ASP (Sepolia): `https://api-dev.0xbow.io` (quickstart). Sepolia ASP
  public key `0x18656ba6d7862cb11d995afe20bf8761edee05ec28aa29bfbcf31ebd19dede71`
  (Sepolia page).
- Production relayer base:
  `https://relayer-v2-prod-149184580131.us-east1.run.app`
  (docs llms-full, BNB relayer configuration; one multi-chain service,
  `/v1/details` lists chains 1, 4114, 56 as `bsc`). Signer EOA
  `0x9e2f1B234953F46c6091636290E9035618EA3C07`. Processors: PrivacyPoolRelay
  for transfers/withdrawals, RelaySwaps for swaps/reshields
  (`swapsSupported: true`), PPRouter for yield withdrawals.
- Staging relayer (Sepolia): `https://relayer-v2-staging-149184580131.us-east1.run.app`,
  signer `0x4Ba5fF376865b370790A56276C63e7984DCFf1f7`, processor
  `0x762665Dc7aAeeA25DC1759AEBef1F61730497f6e` (quickstart + Sepolia page).
- Relayer API shape (Sepolia page, same pattern per chain): transfers
  `/v1/quote/evm/{chainId}/transfer`, `/v1/relay/evm/{chainId}/transfer`;
  withdrawals `/v1/quote/evm/{chainId}/receive`,
  `/v1/relay/evm/{chainId}/withdrawal`; details
  `GET {url}/v1/details/{chainType}/{chainId}` (type definitions). The SDK's
  `RelayerInteractor` speaks this; Masque should not hand-roll it.
- Fees: vetting fee 0 bps on BNB assets (above). Relayer fee shape on BNB:
  "a fixed component of 21000 plus 10 bps on BNB and USDT, and the fixed
  component alone on ppUSDT" (BNB page, 2026-09-22 read; read `/v1/details`
  at runtime). Fee is quoted before confirming, taken from the asset moved,
  paid visibly on-chain to the relayer; docs' user page says typically ~0.1%
  plus a fixed gas part (https://docs.privacypools.com/using/relayer-fees-and-exact-amounts).
  `maxRelayFee` caps per asset are in the table above. Batch fee math is the
  `/batch-fee` export; `MAX_BATCH` 10.
- Approval flow/time: deposit → note `PENDING` → ASP consumes the
  `LabelRegistered` event, screens, publishes a new association-set root via
  `ASPRegistry.updateASPRoot` → next `discoverNotes()` flips the note to
  `ACTIVE`. Rejected notes stay recoverable by ragequit. Quickstart, verbatim:
  "Wait for ASP approval (**often within an hour, up to 7 days**)".
  https://docs.privacypools.com/introduction/quickstart
- **Keystore registration (missing from brief):** "Register before you spend.
  You can deposit first, but transfer, withdraw, and ragequit all prove
  keystore membership, so a deposit made by an unregistered wallet can be
  neither spent nor recovered until its owner registers."
  `session.registerKeystore()` is **two transactions** paid by the owner
  (main wallet). On BNB mainnet that is real gas from main, once per owner,
  and it publishes the viewing public key on-chain bound to the main address.
  The stranger still is not linked by the withdrawal proof, but the demo
  budget and the privacy write-up must include this step honestly.
  Relayed registration exists (`prepareRelayedRegistration`,
  `registerAndWithdraw`) on the full relay, which BNB has.

### Which v2 features actually exist in the SDK API — CONFIRMED from type definitions

`PoolSession` methods (core-sdk.d.ts, all present in 1.1.0):

- Deposit: `prepareDeposit`, `deposit`, `executeDeposit`, `depositFor`,
  `prepareDepositFor` (deposit for a recipient).
- Private transfer inside the pool: `prepareTransfer`, `relayTransfer`,
  `transfer`, `executeTransfer`, `prepareColdStartTransfer`, payment requests
  (`generatePaymentRequest`, `prepareFulfillPaymentRequest`).
- Withdrawal to a public address (the stranger-funding path):
  `prepareWithdraw`, `relayWithdraw`, `withdraw`, `executeWithdraw`,
  `prepareRegisterAndWithdrawRelay`, `registerAndWithdraw`.
- Batch withdrawal: `prepareBatchWithdraw`, `relayBatchWithdraw`,
  `selfSubmitBatchWithdraw` + `/batch-fee` fee math. **Batch fees: yes.**
- Ragequit: `prepareRageQuit`, `rageQuit`, `executeRageQuit`. **Yes** —
  public exit to the note owner, no ASP approval needed, label published
  on-chain so the deposit is linkable to the recovery.
- Keystore: `isKeystoreRegistered`, `registerKeystore`,
  `prepareRegisterKeystore`, `executeRegisterKeystore`,
  `prepareRelayedRegistration`, `rotateRevocableKey`,
  `discoverRevocableKeyIndex`.
- Notes: `discoverNotes`, `addNotes`, `markNotesSpent`, `markNotesExited`,
  `purgePhantomNotes`, `importReceivedNote`.
- Export/import: `exportAccount`, `importAccount`, `exportAccountSealed`,
  `importAccountSealed` (passphrase-sealed envelope).
- Swaps/reshield: `prepareSwapQuote`, `relayWithdrawAndSwap`,
  `prepareReshieldQuote`, `relayReshield`, cross-chain variants,
  `swapAndDeposit`. (LiFi-backed; `LIFI_SWAP_EXECUTORS` even lists chain 56.)
- Yield: `session.yield` / `session.yields` / `session.yieldFor(...)` with
  `deposit`, `withdraw`, `earned`, `token`, `router` sessions, configured via
  `.withYieldDeployment(...)` / `.withYieldDeployments(...)` /
  `.withRelayerDetails(...)`. **ppUSDT yield: yes on BNB**, but
  `YIELD_DEPLOYMENTS` built-in is empty — supply the BNB yield deployment
  from the docs table above or from relayer `/v1/details`.
- Stealth withdrawal glue: `RelayerInteractor.relayWithAnnounce` plus the
  `/stealth` module (V7). Not available on Sepolia's older relay (V5).

So every feature the brief wants to show — private transfer, batch fees,
ppUSDT yield, ragequit, stealth — exists in the 1.1.0 API. The constraint is
deployment/relay support per chain, not SDK surface.

---

## V5. BSC testnet deployment? Sepolia deployments

### Official BSC testnet (chainId 97) deployment — NOT FOUND

- Official deployments page lists exactly: Ethereum mainnet (1), BNB Chain
  (56), Citrea (4114), Sepolia testnet. No BSC testnet.
  https://docs.privacypools.com/deployments
- SDK `DEPLOYMENTS` contains only Sepolia; internal allowlist is
  Sepolia/Arbitrum/Base. No 97 anywhere in the package.
- Search for an official 0xbow BSC testnet deployment returned only
  third-party hackathon entries running their own chain-97 stacks/ASP/relayer.
  Those are not official and must not be used as Masque's dev deployment.
- CONFIRMS brief §3.4: no official BSC testnet deployment; Sepolia is the
  canonical dev network. (Docs note production has since expanded beyond the
  three listed chains per 0xbow's launch post — Arbitrum, Base, OP, Robinhood
  Chain — but still no BSC testnet.)

### Sepolia deployment — CONFIRMED

Source: https://docs.privacypools.com/deployments/sepolia (crawled 2026-12-29),
matching the SDK's built-in table exactly:

| Contract | Sepolia (11155111) V9 |
|---|---|
| PoolVault | `0x09b94d3127019298757A6ceeB7911922085f7C01` |
| Entrypoint | `0xEB3e3961008952348445513e418ad6F43C23ca9a` |
| Keystore | `0x6d264aCb9C3A7A3105c29470AfE2F5F1EC203C73` |
| ASPRegistry | `0x35D29EFDCf067599ab4A53cf40229477f0b1cA9c` |
| PrivacyPoolRelay (processor, app-configured) | `0x762665Dc7aAeeA25DC1759AEBef1F61730497f6e` |
| Relayer signer EOA | `0x4Ba5fF376865b370790A56276C63e7984DCFf1f7` |

Tokens: native ETH placeholder `0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee`,
USDC `0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238`, USDT
`0xaA8E23Fb1079EA71e0a56F48a2aA51851D8433D0`. Asset config (enabled,
minAmount, vettingFeeBPS, maxRelayFee) is read live via
`Entrypoint.assets(asset)`; the page does not pin Sepolia minimums.

Sepolia limitations that shape Tier 2 testing (Sepolia page, verbatim in
substance): the V9 relay "exposes `relay()` only: `relayBatch`,
`relayAndAnnounce`, `registerAndRelay`, and `MAX_BATCH()` were added to the
contract afterwards, so **batch and stealth withdrawal are not available
against this address** until the relay is redeployed." No yield router or
RelaySwaps registered for Sepolia. So on Sepolia Masque can prove deposit →
approval → relayed withdrawal → private transfer → ragequit, but **batch,
stealth-withdraw and ppUSDT yield can only be exercised on BNB mainnet**
(tiny amounts, exact-amount approval) or against a local fork. Plan the demo
script around that split; do not promise a Sepolia stealth-withdraw proof.

---

## V6. Recovery-phrase / seed derivation for note secrets

### Mnemonic derivation — NOT FOUND. Signature derivation — CONFIRMED

- No `mnemonic`, `recovery phrase`, `seed phrase`, or BIP-39 API anywhere in
  the tarball's type definitions or README (grep, 2026-12-29).
- What exists: `CryptoService.deriveKeysFromSignature(config)` where config is
  `DeriveFromSignatureConfig {signature, signerAddress, revocableKeyIndex,
  addressHash}`. Two-stage HKDF-SHA256: `rootSecret = HKDF(ikm = r of the
  signature, salt = signerAddress, info = "Standardized-Secret-Derivation-v1-Root")`,
  then `appSecret = HKDF(ikm = rootSecret, salt = APP_IDENTIFIER, info =
  "Standardized-Secret-Derivation-v1-App")`, then a layered HKDF tree to the
  three private keys (nullifying, revocable, viewing) + X25519 viewing public
  key. `APP_IDENTIFIER` is literally `"TODO-privacy-pools-v2"` and the type
  doc says it is final and must never change.
- The integrator must build the EIP-712 payload themselves:
  `buildSecretDerivationPayload` is **not** an SDK export; docs say copy it
  from `v2-monorepo/apps/sample/src/keystore/secretDerivationPayload.ts`.
  `addressHash` must equal `keccak256(signerAddress)` or derivation throws.
- Signing the same payload again re-derives the same keys (quickstart), so
  recovery = main wallet re-signs once per session. That fits Masque: the
  main wallet key is already in the keyring; no extra seed material to store.
  But it means protocol keys are bound to the **main wallet address** — one
  pool identity per main wallet, not per stranger. Strangers are withdrawal
  recipients, not pool accounts. That matches the brief's model; say it
  plainly in the write-up.
- Note secrets themselves are random (`generateSecret()` returns a random
  BN254 field element), encrypted into note payloads for the recipient's
  viewing key, and rediscovered by `discoverNotes()` scanning. There is no
  deterministic note-secret derivation from a phrase to implement; recovery is
  re-derive keys + rescan. Local note state can be backed up with
  `exportAccountSealed(passphrase)` / `importAccountSealed(...)`.
- Brief fallback ("derive note secrets from our own seed") is therefore
  unnecessary and would diverge from the protocol. CONTRADICTS BRIEF
  assumption that an SDK recovery-phrase derivation might exist; the
  signature scheme replaces it.

---

## V7. `/stealth` export and ERC-5564

### Exists and implements ERC-5564 — CONFIRMED

- Export `./stealth` is in the published exports map (V4). README:
  "Stealth-address derivation and scanning (canonical and FluidKey schemes)".
- Official docs: https://docs.privacypools.com/concepts/stealth-addresses,
  https://docs.privacypools.com/sdk/stealth,
  https://docs.privacypools.com/operations/stealth-withdraw (crawled
  2026-12-29).
- Two schemes, dispatched on the meta-address tag:
  - `SCHEME_CANONICAL = 0x0001` — the ERC-5564 secp256k1 scheme: spending +
    viewing compressed pubkeys, ECDH against the viewing key, point addition
    `S = B + hash·G`, 33-byte compressed ephemeral key, view tag = first byte
    of the shared hash, scanning with the viewing key alone.
  - `SCHEME_FLUIDKEY = 0xfffe` — placeholder id until registered: single
    uncompressed spending key, ECDH against the spending key, multiplication
    `S = B·hash`, 65-byte ephemeral key, scanning needs the spending key
    online. Masque should use canonical only.
- Exact exports (stealth.d.ts): `SCHEME_CANONICAL`, `SCHEME_FLUIDKEY`,
  `CANONICAL_ANNOUNCER_ADDRESS`, `assertCanonicalAnnouncer`,
  `ERC5564_ANNOUNCE_ABI`, `resolveRecipient`, `generateEphemeralKeyPair`,
  `deriveStealthAddress`, `deriveStealthSharedSecret`,
  `prepareStealthWithdrawal`, `composeWithdrawalBundle`, `buildAnnounceCall`,
  `verifyAnnouncementBindsToWithdrawal`, `toStealthAnnouncementFields`,
  `computeViewTag`, `encodeViewTagAsMetadata`, `VIEW_TAG_BYTES`,
  `encodeStealthDepositPayload`, `decodeStealthDepositPayload`, plus
  re-exported `scanAnnouncement`, `deriveStealthPrivateKey`,
  `recoverStealthSharedSecret`, `scanDepositNoteData` and the error classes.
- Canonical announcer singleton:
  `0x55649E01B5Df198D18D95b5cc5051630cfD45564` — "deployed at the same address
  on every supporting chain"; `assertCanonicalAnnouncer` throws for any other
  address. Whether that singleton actually has code on BSC mainnet/testnet
  was **not** verified in this spike (no chain calls made); check
  `eth_getCode` on 56 and 97 before Tier 4 relies on it. This overlaps spike
  V8.
- Atomic path: stealth withdrawal = ordinary withdrawal to the derived
  one-time address + ERC-5564 announcement in one tx via
  `PrivacyPoolRelay.relayAndAnnounce`, submitted with
  `RelayerInteractor.relayWithAnnounce`. Available on BNB mainnet's full
  relay; **not** on Sepolia's V9 relay (V5). Stealth does not compose with
  batch withdrawal or yield unwrap (docs).
- Gaps Masque must fill itself:
  - No `st:bnb:` meta-address string parsing/formatting. `resolveRecipient`
    takes `{kind:"canonical", spendingPubKey, viewingPubKey}` or
    `{kind:"raw", spendingPubKey}` hex keys. The p11 QR/meta-address encoding
    is ours to define (ERC-5564 meta-address = spending‖viewing compressed
    keys).
  - No ERC-6538 registry lookup in the SDK ("ERC-6538 registry lookup …
    land in v6+ per STLTH-05", stealth.d.ts). Registry work is V8/ours.
  - No announcement log scanner: `scanAnnouncement` checks one announcement;
    fetching `Announcement` logs from the announcer (RPC `eth_getLogs`, with
    the BNB public-RPC log limitation below) is ours.
- Interop caveat, verified in SDK source: canonical shared-secret hashing is
  `keccak256(65-byte uncompressed point including the 0x04 prefix)`
  (stealth.js: `getSharedSecret(..., isCompressed=false)` then
  `keccak_256(sharedUncompressed)`), while FluidKey hashes the 64-byte
  `x‖y` (`slice(1)`). Other ERC-5564 implementations hash the 33-byte
  compressed point or 64-byte `x‖y`, so a third-party stealth sender using a
  different encoding will derive a different one-time address that Masque's
  SDK-based scanner will not find, and vice versa. Within Masque (send +
  receive both via this SDK) it is consistent. State this in the README
  honest-limits; do not claim universal ERC-5564 wallet interop.

---

## Runtime needs in a Chrome MV3 extension

- **Proving is client-side Groth16** via `snarkjs` (`groth16.fullProve` /
  `verify`) with `circomlibjs` Poseidon (`buildPoseidon`). Circuit WASM +
  proving keys are **not bundled in the npm package**. Options:
  `IpfsCircuitArtifacts` fetches from IPFS gateways (default
  `https://ipfs.io/ipfs`) against `DEFAULT_CIRCUIT_MANIFEST` — 27 circuits
  (`deposit`, `ragequit`, `transact_1x1`…`transact_5x5`), each with pinned
  CIDs + sha256 digests, verified on download; `LocalCircuitArtifacts` reads
  a filesystem directory (Node only); or a custom `ICircuitArtifacts` loader
  via `.withCircuitArtifacts(...)`. Docs' browser route is a sample-app
  `FetchCircuitArtifacts` serving copied artifacts from the app's own origin.
  For Masque: bundle only the circuits we use (deposit, ragequit,
  transact_1x1, transact_1x2 at most) inside the extension, or fetch via
  mixFetch with digest checks. Direct IPFS-gateway fetch would violate the
  Tier 3 Leak Guard CSP. Artifact byte sizes: NOT MEASURED in this spike
  (gateway HEAD returned 403 from this environment); measure before
  committing to bundling, zkeys are usually the large part.
- **Workers/WASM:** the SDK bundle itself spawns no workers. Its deps do the
  heavy lifting: snarkjs/ffjavascript can use workers internally, and
  circomlibjs/ffjavascript ship WASM. Expect to need `wasm-unsafe-eval` in
  the extension CSP and to run proving in an offscreen document or extension
  page, not the MV3 service worker. This must be proven in the Tier 0/2
  scaffold spike; it is the same risk class as the Nym offscreen spike (V9).
- **Node polyfills:** bundle imports are browser-safe at the top level
  (@noble/*, viem, zod, pino, snarkjs, circomlibjs, @zk-kit/lean-imt,
  @ethereumjs/rlp). Node built-ins (`fs/promises`, `path`, `crypto`) are
  lazily dynamic-imported only by the file storage service — avoid
  `{type:"file"}` storage and `LocalCircuitArtifacts` and no polyfill shim
  should be needed for those. `pino`/`pino-pretty` in a browser bundle needs
  a bundler check (pino has a browser build; pino-pretty is a transport).
  circomlibjs pulls `ethers` v5 transitively. Verify with a real Vite build
  at Tier 0; do not assume.
- **Network surface (for Tier 3 routing):** ASP HTTP, relayer HTTP, IPFS
  gateway (if used), and JSON-RPC via viem `http` transport. Injection points
  exist: `.withHttpClient(IHTTPClient)` covers ASP/relayer/IPFS traffic;
  `.withRpcInteractor(IRPCInteractor)` covers RPC. So mixFetch routing is
  architecturally possible without forking the SDK. Default timeout 15 s,
  3 retries in `HTTPClient` — mixnet latency may need tuning.
- **BNB RPC log limitation:** "The public BNB Chain RPC
  (`bsc-dataseed.binance.org`) serves calls but not `eth_getLogs` at any
  range, so note discovery on this chain needs an archive-capable provider;
  the 0xbow frontend treats an Alchemy key as effectively required here"
  (BNB docs page). `discoverNotes()` and stealth scanning both need logs.
  Masque needs an archive-capable BNB RPC endpoint (config, not hardcoded
  key in repo) or must lean on ASP-served data where the SDK allows it.
  This is a real demo-day dependency; decide the provider before Tier 2.

---

## Go / no-go risks for Tier 2

GO, with these risks owned explicitly:

1. **Approval latency (highest demo risk).** Up to 7 days per docs. Mitigation
   already in plan: pre-deposit demo notes days ahead on both Sepolia and
   BNB mainnet, show PENDING honestly in p06. If approval has not landed by
   recording day, the video shows Sepolia + ragequit and says why.
2. **Keystore registration cost/step.** Two main-wallet transactions before
   first spend, per chain. On BNB mainnet that is real gas on top of the
   0.02 BNB minimum deposit; the exact-amount approval ask to Vickman must
   include registration + deposit + relayer fee headroom, not just 0.02 BNB.
3. **Asset mismatch with design.** Plain USDT cannot be shielded on BNB;
   stranger funding is BNB (min 0.02) or ppUSDT (min 10 shares). p05/p06 copy
   and amounts must be reworked around BNB-first funding.
4. **Sepolia cannot prove batch/stealth/yield.** Those proofs exist only on
   BNB mainnet (or a fork). Budget tiny mainnet amounts for one stealth
   withdraw and optionally one ppUSDT round trip, or cut them from the video.
5. **Archive RPC dependency on BNB** for note discovery/stealth scan.
   Public RPC will not serve `eth_getLogs`.
6. **Extension runtime unknowns:** snarkjs/circomlibjs WASM + possible
   workers under MV3 CSP, circuit artifact size/bundling, pino in browser
   bundle. Prove in Tier 0 scaffold before Tier 2 dates are committed.
7. **Docs/SDK drift.** SDK README says mainnet not deployed; docs deployment
   pages were read 2026-09-22; launch post lists more chains than the
   deployments page. Read `Entrypoint.assets`, relayer `/v1/details`, and
   verifier addresses live before quoting fees or recording.
8. **Trust/honesty items for the write-up:** ASP can withhold or revoke
   approval (ragequit always exits publicly); relayer is 0xbow's; protocol
   keys bind to the main wallet; stealth encoding interop caveat (V7).

## Sources

- npm registry metadata + 1.1.0 tarball (package.json, README, dist/*.d.ts,
  dist/index.js, dist/stealth.js): https://registry.npmjs.org/@0xbow%2Fprivacy-pools-v2-sdk — checked 2026-12-29
- https://docs.privacypools.com/deployments — crawled 2026-12-29
- https://docs.privacypools.com/deployments/bnb — crawled 2026-12-29 (values read 2026-09-22 per page)
- https://docs.privacypools.com/deployments/sepolia — crawled 2026-12-29
- https://docs.privacypools.com/introduction/quickstart — crawled 2026-12-29
- https://docs.privacypools.com/concepts/stealth-addresses — crawled 2026-12-29
- https://docs.privacypools.com/sdk/stealth — crawled 2026-12-29
- https://docs.privacypools.com/operations/stealth-withdraw — crawled 2026-12-29
- https://docs.privacypools.com/using/relayer-fees-and-exact-amounts — crawled 2026-12-29
- https://docs.privacypools.com/llms-full.txt — crawled 2026-12-29 (production relayer base URL)
- https://0xbow.io/blog/privacy-pools-v2-is-live — crawled 2026-12-29 (chain list expansion)
