import { M as MetaAddress, E as EphemeralKeyPair, a as StealthDerivation, b as SchemeId, C as CompressedPubKey, U as UncompressedPubKey, H as Hex, c as EvmAddress, A as Announcement } from './scan-CT8Da9R-.cjs';
export { d as CanonicalAnnouncement, e as CanonicalMetaAddress, D as DepositStealthMatch, f as DerivePrivCredentials, F as FluidKeyAnnouncement, g as FluidKeyMetaAddress, h as SCHEME_CANONICAL, i as SCHEME_FLUIDKEY, j as Scalar32, S as ScanCredentials, k as assertNever, l as deriveStealthPrivateKey, r as recoverStealthSharedSecret, s as scanAnnouncement, m as scanDepositNoteData } from './scan-CT8Da9R-.cjs';
import { StealthAnnouncementFields } from '@privacy-pools-v2/core-sdk';

/**
 * STLTH-13: ephemeral keypairs MUST come from a CSPRNG, never from a deterministic
 * derivation. The function signature takes the target scheme but NO seed argument
 * so [DEV-13] (no seed parameter) holds at the type level.
 *
 * Public-key format differs per scheme: canonical scheme 1 uses 33-byte
 * compressed; FluidKey uses 65-byte uncompressed. The scheme-aware generator
 * returns the right format for the recipient's variant.
 */
declare const generateEphemeralKeyPair: (scheme: SchemeId) => EphemeralKeyPair;
/**
 * Dispatch boundary (STLTH-19). Reads the meta-address's declared scheme and
 * routes to the per-scheme derive function. The `schemeId` argument is a
 * caller-asserted defensive check; a mismatch between `metaAddress.scheme`
 * and `schemeId` hard-errors before any cryptography happens.
 *
 * Canonical scheme 1: see `derive-canonical.ts`.
 * FluidKey variant:   see `derive-fluidkey.ts`.
 */
declare const deriveStealthAddress: (metaAddress: MetaAddress, ephemeral: EphemeralKeyPair, schemeId: number) => StealthDerivation;
/**
 * Sender-side ECDH shared-secret hash for `metaAddress`/`ephemeral` — the same value
 * `deriveStealthAddress` computes internally as an intermediate (`h`) but does not expose,
 * since STLTH-14 keeps its return surface to `{stealthAddress, announcement}` only. Exposed
 * here as a separate, explicit function for callers that need a symmetric key only the
 * sender and the eventual recipient (via `ECDH(recipient_priv, eph_pub)`, same commutative
 * property) can derive, without inventing a new key-exchange primitive — e.g. encrypting an
 * arbitrary payload for delivery alongside a stealth address, outside the fixed-size ERC-5564
 * `metadata` field.
 *
 * Not sensitive to expose to the sender: the caller already holds `ephemeral.privateKey` and
 * could recompute this value unassisted — this just saves it re-deriving the ECDH itself.
 *
 * @throws {StealthAddressUnsupportedSchemeError} If `schemeId` is not a recognized scheme.
 * @throws {StealthAddressSchemeMismatchError} If `schemeId` does not match `metaAddress.scheme`.
 */
declare const deriveStealthSharedSecret: (metaAddress: MetaAddress, ephemeral: EphemeralKeyPair, schemeId: number) => Uint8Array;

/**
 * Packed payload embedded in a plain deposit's `noteData.data` field to deliver a
 * stealth-owned note's encrypted secret without a distinguishing on-chain event —
 * the "Camouflaged dust-rescue delivery" design (superseding the earlier
 * `RelaySwaps.rescueDust`/`DustRescued` approach, which publicly tagged rescue
 * deposits and shrank their anonymity set). Unlike ERC-5564's fixed 1-byte
 * `metadata` field, `noteData.data` is arbitrary-length, so the full announcement
 * payload can travel here instead of a separate event.
 *
 * Wire layout: `schemeId (2 bytes, big-endian) ‖ ephemeralPubKeyLen (1 byte) ‖
 * ephemeralPubKey ‖ viewTag (1 byte) ‖ encryptedNoteSecret (remainder)`.
 * `ephemeralPubKey` is length-prefixed because its width differs by scheme (33
 * bytes compressed vs. 65 bytes uncompressed); `schemeId` gets 2 bytes because
 * FluidKey's placeholder id (`0xfffe`) does not fit in 1.
 */
interface StealthDepositPayload {
    readonly schemeId: SchemeId;
    readonly ephemeralPubKey: CompressedPubKey | UncompressedPubKey;
    readonly viewTag: number;
    readonly encryptedNoteSecret: Hex;
}
/**
 * Sender-side (relayer/prover) packing — the counterpart consumed by
 * `scanDepositNoteData` (`scan.ts`) on the recipient side.
 *
 * @throws {StealthAddressDeriveError} If `viewTag` is out of range or `ephemeralPubKey`
 *   is too long to length-prefix in a single byte.
 */
declare const encodeStealthDepositPayload: (payload: StealthDepositPayload) => Hex;
/**
 * Recipient-side raw header decode — scheme-agnostic byte unpacking only, no
 * cryptography. Malformed/truncated/unrecognized-scheme input returns `null`
 * rather than throwing: `noteData.data` scanning sweeps every ordinary deposit
 * event (most of which were never a stealth payload at all), so a parse miss is
 * the expected common case, not an error.
 *
 * @internal Dispatched-to from `scanDepositNoteData` in `scan.ts`.
 */
declare const decodeStealthDepositPayload: (data: Hex) => StealthDepositPayload | null;

/**
 * ERC-5564 Announcer ABI - the single function we touch. Pinned here rather
 * than imported from a contracts package so that the SDK can produce calldata
 * without depending on the on-chain artifact bundle (which lives in PP's
 * monorepo, not here).
 */
declare const ERC5564_ANNOUNCE_ABI: readonly [{
    readonly type: "function";
    readonly name: "announce";
    readonly stateMutability: "nonpayable";
    readonly inputs: readonly [{
        readonly name: "schemeId";
        readonly type: "uint256";
    }, {
        readonly name: "stealthAddress";
        readonly type: "address";
    }, {
        readonly name: "ephemeralPubKey";
        readonly type: "bytes";
    }, {
        readonly name: "metadata";
        readonly type: "bytes";
    }];
    readonly outputs: readonly [];
}];
/**
 * A single on-chain call: target + ABI-encoded calldata. The relayer takes a
 * pair of these (`withdrawCall + announceCall`) and submits atomically
 * (STLTH-03).
 */
interface EvmCall {
    readonly to: EvmAddress;
    readonly data: Hex;
}
/**
 * Build the announce EvmCall (target + calldata) for a given announcer
 * deployment address. STLTH-20: the announcer must be the canonical EIP-5564
 * CREATE2 deployment; any other address is refused at this single chokepoint
 * so every code path that emits an announce call (bundle composer, direct
 * caller, future relayer-extension shims) gets the same enforcement.
 */
declare const buildAnnounceCall: (announcement: Announcement, announcerAddress: EvmAddress) => EvmCall;

/**
 * The sender-side bundle passed to the relayer. STLTH-03 requires atomic
 * submission of both calls in a single EVM transaction (multicall-style).
 *
 * STLTH-18 (v3): the bundle composer asserts that the withdrawal's destination
 * address equals the announcement's stealth address. A relayer that swaps one
 * but not the other (e.g. by mutating the announce calldata mid-flight while
 * leaving the withdraw intact) would produce an on-chain trace where the
 * recipient's binding-verifier (see `discoveryBinding.ts`) refuses to accept
 * the announcement.
 */
interface StealthWithdrawalBundle {
    readonly withdraw: EvmCall;
    readonly announce: EvmCall;
}
/**
 * Caller-provided shape: the PP withdrawal call plus an out-of-band declaration
 * of its destination. We can't decode the withdrawal proof's calldata here
 * (PP's withdraw arg layout lives elsewhere); the caller is the only party who
 * already knows the destination at the moment they construct the proof, so
 * they declare it. The composer then asserts it matches the announcement.
 *
 * Misuse (caller lies about destination): the resulting bundle would post an
 * announcement that doesn't match what actually happens on-chain. The
 * recipient's `verifyAnnouncementBindsToWithdrawal` would still reject it, so
 * the misuse is detected at recovery time, but the user wastes a withdrawal.
 * For defense in depth we recommend the caller pass `declaredDestination`
 * directly from the same SDK call that produced the proof's public signals.
 */
interface DeclaredWithdrawCall {
    readonly to: EvmAddress;
    readonly data: Hex;
    /** The destination address that the PP withdrawal proof's public signals attest to. */
    readonly declaredDestination: EvmAddress;
}
/**
 * Compose the atomic (withdraw, announce) bundle that the relayer must submit
 * as a single EVM transaction. STLTH-18 binding is enforced here: the
 * announcement's `stealthAddress` MUST equal the declared withdrawal
 * destination. Throws `StealthAddressAnnouncementError` if not.
 */
declare const composeWithdrawalBundle: (withdrawCall: DeclaredWithdrawCall, announcement: Announcement, announcerAddress: EvmAddress) => StealthWithdrawalBundle;

/**
 * The minimum recipient-side view of a PoolVault.Withdrawal event. The
 * scanner reads withdrawal logs by transaction hash; both the destination
 * address and the tx hash are load-bearing for the v4 binding check.
 *
 * Producing this struct lives outside the stealth module - PP's existing
 * scanner / log-reader code already does it under the audit-receipt and
 * payment-requests services. This module just consumes it.
 */
interface WithdrawalLogEvent {
    readonly txHash: Hex;
    readonly destination: EvmAddress;
}
/**
 * Recipient-side STLTH-18 binding verifier.
 *
 * After `scanAnnouncement` returns a positive match, the recipient's wallet
 * MUST also confirm that a `PoolVault.Withdrawal` event in the SAME on-chain
 * transaction as the announcement sent funds to the announced stealth
 * address.
 *
 * v4 hardening (audit BIND-01): the verifier now requires the caller to
 * supply `announcementTxHash` and refuses any withdrawal whose `txHash` does
 * not equal it. Without this, a caller could pass withdrawals from an
 * unrelated transaction and get a false-positive accept. Throwing rather
 * than returning false on a tx-hash mismatch surfaces the misuse loudly
 * rather than silently rejecting.
 *
 * Inputs:
 *   announcementTxHash   - the tx hash that emitted the Announcement event
 *   announcement         - the announcement payload (in-memory)
 *   withdrawalsInSameTx  - all PoolVault.Withdrawal events extracted from
 *                          the on-chain receipt of `announcementTxHash`.
 *                          Every element's `txHash` MUST equal
 *                          `announcementTxHash`; mixing-in withdrawals from
 *                          a different tx throws.
 *
 * Returns `true` iff at least one withdrawal in the same tx paid the
 * announced stealth address.
 *
 * Pure / structural; no curve math.
 */
declare const verifyAnnouncementBindsToWithdrawal: (announcementTxHash: Hex, announcement: Announcement, withdrawalsInSameTx: readonly WithdrawalLogEvent[]) => boolean;

/**
 * Recipient identifier modes accepted by the SDK.
 * - `raw` — a 65-byte uncompressed spending pubkey → the FluidKey variant (`0xfffe`).
 * - `canonical` — a spending + viewing compressed-key pair (the `st:eth:` meta-address) → the
 *   spec-compliant canonical EIP-5564 scheme (`0x0001`). This is the view/spend-separated option
 *   that standard ERC-5564 scanners discover (M-2: makes canonical reachable through the orchestrator).
 *
 * ERC-6538 registry lookup and `username.fkey.eth` CCIP-Read resolution land in v6+ per STLTH-05.
 */
type RecipientIdentifier = {
    readonly kind: "raw";
    readonly spendingPubKey: Hex;
} | {
    readonly kind: "canonical";
    readonly spendingPubKey: Hex;
    readonly viewingPubKey: Hex;
};
/**
 * Resolve a recipient identifier to a `MetaAddress`.
 *
 * Two modes are implemented (M-2):
 *   - `raw` -> FluidKey variant: a single 65-byte uncompressed secp256k1 point
 *     (`0x04 || X || Y`), hex-encoded.
 *   - `canonical` -> CanonicalMetaAddress: two 33-byte compressed points
 *     (spending + viewing) per EIP-5564 scheme 1.
 * In both modes the resolver validates curve membership before returning.
 *
 * STLTH-05 declares the resolver's eventual scope: the above + `*.fkey.eth` ENS
 * resolution + ERC-6538 fallback. Those ENS/ERC-6538 paths remain deferred to a
 * subsequent slice.
 */
declare const resolveRecipient: (identifier: RecipientIdentifier) => MetaAddress;

/**
 * Caller-supplied PP withdraw-call generator. Given a stealth EVM address
 * (the destination), the caller returns the proof-bearing `EvmCall` to the
 * PoolVault that withdraws funds there. The orchestrator does NOT decode or
 * inspect the calldata; it trusts the caller to bind the stealth address
 * into the proof's public signals.
 *
 * STLTH-04 (no PP-contract changes) means the orchestrator can't synthesize
 * the proof itself; PP's existing SDK is the only party that knows the
 * withdrawal arg layout for any given pool. So this is a callback.
 */
type WithdrawCallGenerator = (stealthAddress: EvmAddress) => Promise<EvmCall> | EvmCall;
/**
 * Input to `prepareStealthWithdrawal`.
 *
 * - `recipient`           - identifier resolved to a MetaAddress via `resolveRecipient`
 * - `generateWithdrawCall` - caller-supplied PP withdraw proof generator
 * - `announcerAddress`    - the deployed ERC-5564 Announcer contract address
 * - `schemeId`            - OPTIONAL. If passed, defensive check against
 *   `resolveRecipient(recipient).scheme`; mismatch hard-errors (STLTH-19).
 *   If omitted, the resolved meta-address's declared scheme is used.
 *
 * STLTH-13 / v5 audit ENTROPY-08: the orchestrator does NOT accept a
 * caller-supplied ephemeral keypair. A caller passing a deterministic /
 * reused keypair would silently collapse the unlinkability property. Tests
 * that need a fixed ephemeral should call the low-level `deriveStealthAddress`
 * directly (which exposes the seam) and bypass this orchestrator.
 */
interface StealthWithdrawalRequest {
    readonly recipient: RecipientIdentifier;
    readonly generateWithdrawCall: WithdrawCallGenerator;
    readonly announcerAddress: EvmAddress;
    readonly schemeId?: SchemeId;
}
/**
 * Top-level orchestrator for the SDK's stealth-withdrawal flow.
 *
 * Sequence (DESIGN.md §4):
 *   1. Resolve the recipient identifier to a MetaAddress.
 *   2. Generate (or accept) a CSPRNG-fresh ephemeral keypair.
 *   3. Derive the stealth address + announcement payload.
 *   4. Ask the caller for the PP withdraw call bound to that destination.
 *   5. Compose the atomic (withdraw, announce) bundle. STLTH-18 binding
 *      check runs in `composeWithdrawalBundle`.
 *   6. Return the bundle. Caller hands it to the relayer.
 *
 * STLTH-14: the returned bundle never contains the recipient meta-address.
 * The orchestrator passes `metaAddress` to `deriveStealthAddress` and drops
 * its reference; downstream functions only see the stealth address.
 */
declare const prepareStealthWithdrawal: (request: StealthWithdrawalRequest) => Promise<StealthWithdrawalBundle>;

/**
 * STLTH-09 fixes the view tag at 1 byte (the ERC-5564 spec permits 0-4 bytes).
 *
 * 1 byte gives a 256x speedup on recipient scanning. False positives still
 * pass the tag filter at ~1/256 rate but the candidate-address check (a
 * cheap scalar mult + keccak) rejects them with no fund-recovery risk.
 */
declare const VIEW_TAG_BYTES: 1;
/**
 * Derive the 1-byte view tag from the keccak hash of the per-scheme ECDH
 * shared secret. The hash itself is computed once per scheme (`computeCanonicalSharedHash`
 * for canonical scheme 1, `computeFluidKeySharedHash` for the FluidKey variant);
 * both the view tag and the stealth-scalar reuse the same 32-byte output.
 *
 * @param sharedHash - 32-byte keccak256 output; the byte layout of the hash
 *                     input differs per scheme but the output width is fixed.
 */
declare const computeViewTag: (sharedHash: Uint8Array) => number;
/**
 * Encode the view tag as a single-byte hex string (0x-prefixed, lowercase)
 * suitable for the ERC-5564 announcement `metadata` field. STLTH-12 forbids
 * any additional metadata bytes.
 */
declare const encodeViewTagAsMetadata: (viewTag: number) => Hex;

/**
 * Bridges a sender-side {@link StealthDerivation} (from `deriveStealthAddress`) to the
 * {@link StealthAnnouncementFields} that `RelayerInteractor.relayWithAnnounce` submits, so the atomic
 * relayed stealth flow is reachable without hand-assembling the fields. Encodes the 1-byte view tag as
 * `metadata` and the numeric `schemeId` as hex; the stealth sub-package's branded `Hex`/`EvmAddress`
 * are structurally the SDK's `Hex`/`Address` (the cross-package cast is contained here so callers need
 * none). This is a type-only dependency on the SDK's relayer types — no runtime coupling (INTL-01).
 *
 * Usage: `relayWithAnnounce(relayer, { ...withdrawalRelayParams, announcement: toStealthAnnouncementFields(derivation) })`
 * where the withdrawal proof was built paying `derivation.stealthAddress`.
 */
declare const toStealthAnnouncementFields: (derivation: StealthDerivation) => StealthAnnouncementFields;

/**
 * Base class for every stealth-module error. Lets callers
 * `catch (e instanceof StealthAddressError)` to handle the family.
 */
declare class StealthAddressError extends Error {
    constructor(message: string);
}
/**
 * Thrown when ECDH, scalar multiplication, or hex decoding fails on the
 * derivation path.
 */
declare class StealthAddressDeriveError extends StealthAddressError {
    constructor(message: string);
}
/**
 * STLTH-01 + STLTH-19: an unrecognised scheme id reached the dispatch boundary.
 * Phase 2 supports canonical scheme 1 (`0x0001`) and the FluidKey variant
 * (`0xfffe` until STLTH-21 partnership registration lands).
 */
declare class StealthAddressUnsupportedSchemeError extends StealthAddressError {
    constructor(received: number);
}
/**
 * STLTH-19: the schemeId argument and the metaAddress.scheme field
 * disagreed. Hard-error at the dispatch boundary; no silent fallback.
 */
declare class StealthAddressSchemeMismatchError extends StealthAddressError {
    constructor(metaScheme: number, argScheme: number);
}
/**
 * Thrown when an announcement's encoded fields fail invariant checks
 * (e.g. metadata length != 1 byte under STLTH-12).
 */
declare class StealthAddressAnnouncementError extends StealthAddressError {
    constructor(message: string);
}
/**
 * Recipient-side: thrown by `deriveStealthPrivateKey` when the derived
 * stealth private key fails to control the announced stealth address.
 * Signals a Byzantine sender (mangled announcement) or scheme mismatch.
 */
declare class StealthAddressScanIntegrityError extends StealthAddressError {
    constructor(message: string);
}

/**
 * STLTH-20: canonical ERC-5564 Announcer.
 *
 * Deployed via the deterministic CREATE2 deployer `0x4e59b44847b379578588920ca78fbf26c0b4956c`
 * at the SAME address on every chain that supports the standard (Mainnet, Sepolia, Base,
 * Arbitrum, Optimism, Polygon, ...). All EIP-5564 traffic flows through this single instance;
 * using a different address narrows the anonymity set to "users of that other deployment" and
 * is therefore a STLTH-20 violation.
 *
 * VERIFIED (L-1, 2026-07-09) against the EIP-5564 spec's deployment section and the on-chain
 * ScopeLift `ERC5564Announcer` singleton on Etherscan — this checksums to
 * `0x55649E01B5Df198D18D95b5cc5051630cfD45564`.
 * Reference: https://eips.ethereum.org/EIPS/eip-5564 (Deployment Method) ·
 * https://etherscan.io/address/0x55649E01B5Df198D18D95b5cc5051630cfD45564
 */
declare const CANONICAL_ANNOUNCER_ADDRESS: EvmAddress;
/**
 * STLTH-20 enforcement helper. Throws if the caller hands us an announcer
 * address other than the canonical CREATE2 deployment.
 */
declare const assertCanonicalAnnouncer: (announcer: EvmAddress) => void;

export { Announcement, CANONICAL_ANNOUNCER_ADDRESS, CompressedPubKey, type DeclaredWithdrawCall, ERC5564_ANNOUNCE_ABI, EphemeralKeyPair, EvmAddress, type EvmCall, Hex, MetaAddress, type RecipientIdentifier, SchemeId, StealthAddressAnnouncementError, StealthAddressDeriveError, StealthAddressError, StealthAddressScanIntegrityError, StealthAddressSchemeMismatchError, StealthAddressUnsupportedSchemeError, type StealthDepositPayload, StealthDerivation, type StealthWithdrawalBundle, type StealthWithdrawalRequest, UncompressedPubKey, VIEW_TAG_BYTES, type WithdrawCallGenerator, type WithdrawalLogEvent, assertCanonicalAnnouncer, buildAnnounceCall, composeWithdrawalBundle, computeViewTag, decodeStealthDepositPayload, deriveStealthAddress, deriveStealthSharedSecret, encodeStealthDepositPayload, encodeViewTagAsMetadata, generateEphemeralKeyPair, prepareStealthWithdrawal, resolveRecipient, toStealthAnnouncementFields, verifyAnnouncementBindsToWithdrawal };
