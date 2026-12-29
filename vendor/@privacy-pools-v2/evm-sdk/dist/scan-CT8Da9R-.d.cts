/**
 * Two ERC-5564 schemes ship in v1.0:
 *   - SCHEME_CANONICAL (`0x0001`): point-addition variant per EIP-5564. ECDH
 *     against the recipient's viewing pub key; classical view/spend separation.
 *   - SCHEME_FLUIDKEY (`0xfffe`): point-multiplication variant per FluidKey's
 *     deployed kit. ECDH against the spending pub key (STLTH-17 trust
 *     deviation). `0xfffe` is unallocated by EIP-5564; STLTH-21 tracks the
 *     partnership work to register FluidKey's variant under a permanent ID,
 *     at which point this constant moves to that value in a single edit.
 *
 * Dispatch happens on `metaAddress.scheme` (STLTH-19) with `assertNever` in
 * the default arm, so adding a third scheme is a compiler-enforced sweep.
 */
declare const SCHEME_CANONICAL: 1;
declare const SCHEME_FLUIDKEY: 65534;
type SchemeId = typeof SCHEME_CANONICAL | typeof SCHEME_FLUIDKEY;
/**
 * Generic hex string (0x-prefixed, lowercase). Used as the carrier type for
 * the more specific branded sub-types below. Direct consumption should be
 * rare; downstream code should require the specific branded form to catch
 * arg-order swaps at compile time.
 */
type Hex = string & {
    readonly __brand: "Hex";
};
/** 33-byte secp256k1 compressed public key (0x02 or 0x03 prefix + 32-byte X). */
type CompressedPubKey = string & {
    readonly __brand: "CompressedPubKey";
};
/** 65-byte secp256k1 uncompressed public key (0x04 prefix + 32-byte X + 32-byte Y). */
type UncompressedPubKey = string & {
    readonly __brand: "UncompressedPubKey";
};
/** 32-byte secp256k1 scalar (private key or hash output) as lowercase 0x-prefixed hex. */
type Scalar32 = string & {
    readonly __brand: "Scalar32";
};
/** 20-byte EVM address as lowercase 0x-prefixed hex. */
type EvmAddress = string & {
    readonly __brand: "EvmAddress";
};
/**
 * Canonical EIP-5564 meta-address: a tagged pair of compressed pub keys.
 * Encoded on the wire as `st:eth:0x<spending_compressed><viewing_compressed>`
 * (66 bytes hex). The recipient holds the corresponding (spending_priv,
 * viewing_priv) pair; viewing_priv suffices for scanning, spending_priv for
 * spending. Classical view/spend separation.
 */
interface CanonicalMetaAddress {
    readonly scheme: typeof SCHEME_CANONICAL;
    readonly spendingPubKey: CompressedPubKey;
    readonly viewingPubKey: CompressedPubKey;
}
/**
 * FluidKey-variant meta-address: a single uncompressed spending pub key.
 * The viewing key is not part of the wire format; STLTH-17 documents why
 * the scanner only needs spending_priv (the ECDH is against spending_pub,
 * not viewing_pub, in this variant).
 */
interface FluidKeyMetaAddress {
    readonly scheme: typeof SCHEME_FLUIDKEY;
    readonly spendingPubKey: UncompressedPubKey;
}
/**
 * Discriminated union of supported meta-address shapes. Every public SDK
 * entry point dispatches on `metaAddress.scheme` per STLTH-19; the compiler
 * enforces exhaustive switch via `assertNever` in the default arm.
 */
type MetaAddress = CanonicalMetaAddress | FluidKeyMetaAddress;
/**
 * Per-withdrawal CSPRNG-fresh keypair. The public format differs per scheme
 * (canonical uses compressed 33 bytes, FluidKey uses uncompressed 65 bytes),
 * so the type carries both branded options; the scheme-specific derive
 * function generates the right shape and the type-system tolerates either.
 *
 * STLTH-13: the private half MUST come from a CSPRNG, never from a
 * deterministic derivation.
 */
interface EphemeralKeyPair {
    readonly privateKey: Scalar32;
    readonly publicKey: CompressedPubKey | UncompressedPubKey;
}
/**
 * ERC-5564 announcement payload. STLTH-12: metadata is the 1-byte view tag
 * only. STLTH-09: view tag is exactly 1 byte. Per-scheme discriminated union
 * so the bundle composer + scan path both know whether ephemeralPubKey is
 * compressed or uncompressed.
 */
interface CanonicalAnnouncement {
    readonly schemeId: typeof SCHEME_CANONICAL;
    readonly stealthAddress: EvmAddress;
    readonly ephemeralPubKey: CompressedPubKey;
    /** Exactly 1 byte: in [0, 256). */
    readonly viewTag: number;
}
interface FluidKeyAnnouncement {
    readonly schemeId: typeof SCHEME_FLUIDKEY;
    readonly stealthAddress: EvmAddress;
    readonly ephemeralPubKey: UncompressedPubKey;
    readonly viewTag: number;
}
type Announcement = CanonicalAnnouncement | FluidKeyAnnouncement;
/**
 * Sender-side derivation output: the destination address and the
 * announcement payload that MUST accompany the withdrawal atomically
 * (STLTH-02, STLTH-03).
 */
interface StealthDerivation {
    readonly stealthAddress: EvmAddress;
    readonly announcement: Announcement;
}
/**
 * Exhaustiveness helper. The TS compiler infers the type of the argument as
 * `never` when every union case has been handled in a preceding branch; if
 * an unhandled case slips in, this gets called with a real value and the
 * type-check fails. Used in dispatch boundaries per STLTH-19.
 */
declare const assertNever: (x: never) => never;

/**
 * Per-scheme scan inputs. Canonical needs (viewing_priv, spending_pub);
 * FluidKey needs (spending_priv) alone per STLTH-17. The discriminated union
 * keeps the per-scheme arity explicit and prevents callers from passing
 * the wrong material to the wrong scheme.
 */
type ScanCredentials = {
    readonly scheme: typeof SCHEME_CANONICAL;
    readonly viewingPrivateKey: Scalar32;
    readonly spendingPublicKey: CompressedPubKey;
} | {
    readonly scheme: typeof SCHEME_FLUIDKEY;
    readonly spendingPrivateKey: Scalar32;
};
/**
 * Dispatch boundary (STLTH-19): scan an announcement under the matching
 * scheme. Mismatch between `announcement.schemeId` and
 * `credentials.scheme` is a typed error. Otherwise returns the recovered
 * stealth address on a positive match, or null on a miss.
 *
 * **STLTH-18 recipient obligation**: a positive return is necessary but not
 * sufficient. The caller MUST also invoke `verifyAnnouncementBindsToWithdrawal`
 * against the announcement's tx hash; otherwise a Byzantine relayer can mangle
 * the announcement and the recipient will recover a private key controlling
 * an address that never received funds. See `discoveryBinding.ts`.
 */
declare const scanAnnouncement: (announcement: Announcement, credentials: ScanCredentials) => EvmAddress | null;
/**
 * Recipient-side counterpart to `deriveStealthSharedSecret` (`derive.ts`): recomputes the
 * same ECDH shared-secret hash the sender derived, via ECDH commutativity (sender:
 * `ECDH(eph_priv, recipient_pub)`; recipient: `ECDH(recipient_priv, eph_pub)`). Only
 * meaningful after a positive `scanAnnouncement` match — call this to decrypt a payload
 * the sender encrypted under the shared secret (e.g. a stealth-withdrawal announcement's
 * encrypted metadata), not to re-derive the stealth address itself. For a deposit-side
 * payload (`noteData.data`, see `depositPayload.ts`), `scanDepositNoteData` below already
 * returns the shared hash directly — no separate recover step needed there.
 *
 * @throws {StealthAddressSchemeMismatchError} If `announcement.schemeId` does not match `credentials.scheme`.
 */
declare const recoverStealthSharedSecret: (announcement: Announcement, credentials: ScanCredentials) => Uint8Array;
/**
 * Per-scheme stealth private key derivation. Returns the scalar that
 * controls the announced stealth address. Self-validates internally.
 *
 * For canonical: needs (viewing_priv, spending_priv) — the same material the
 * scanner used to prove the announcement was for the user, plus the spending
 * priv to compute the additive offset.
 *
 * For FluidKey: needs only (spending_priv) per STLTH-17.
 */
type DerivePrivCredentials = {
    readonly scheme: typeof SCHEME_CANONICAL;
    readonly viewingPrivateKey: Scalar32;
    readonly spendingPrivateKey: Scalar32;
} | {
    readonly scheme: typeof SCHEME_FLUIDKEY;
    readonly spendingPrivateKey: Scalar32;
};
declare const deriveStealthPrivateKey: (announcement: Announcement, credentials: DerivePrivCredentials) => Scalar32;
/** Positive match from `scanDepositNoteData`: the note's stealth owner, plus everything
 *  needed to decrypt the embedded secret and confirm the match wasn't a tag collision. */
interface DepositStealthMatch {
    readonly stealthAddress: EvmAddress;
    /** ECDH shared secret — pass to `ICryptoService.decrypt(encryptedNoteSecret, sharedSecret)`. */
    readonly sharedSecret: Uint8Array;
    readonly encryptedNoteSecret: Hex;
}
/**
 * Sibling to `scanAnnouncement` for the camouflaged dust-rescue delivery channel: scans
 * a plain deposit's `noteData.data` for a packed stealth payload (see `depositPayload.ts`)
 * instead of an ERC-5564 `Announcement` event. Unlike `scanAnnouncement`, there is no
 * separately claimed on-chain `stealthAddress` to verify a match against — deposit
 * ownership is Poseidon-hashed into the commitment, never plaintext on-chain — so the
 * derived candidate address IS the result on a positive match.
 *
 * Every ordinary (non-stealth) deposit's `data` will fail to parse or fail the view-tag
 * filter here — that's the expected common case, not an error, so this returns `null` on
 * any parse/scheme/tag/derivation miss rather than throwing (same "null on miss" contract
 * `scanAnnouncement` uses, for the same reason: a scanner sweeping many events must not
 * abort on non-matching input).
 */
declare const scanDepositNoteData: (data: Hex, credentials: ScanCredentials) => DepositStealthMatch | null;

export { type Announcement as A, type CompressedPubKey as C, type DepositStealthMatch as D, type EphemeralKeyPair as E, type FluidKeyAnnouncement as F, type Hex as H, type MetaAddress as M, type ScanCredentials as S, type UncompressedPubKey as U, type StealthDerivation as a, type SchemeId as b, type EvmAddress as c, type CanonicalAnnouncement as d, type CanonicalMetaAddress as e, type DerivePrivCredentials as f, type FluidKeyMetaAddress as g, SCHEME_CANONICAL as h, SCHEME_FLUIDKEY as i, type Scalar32 as j, assertNever as k, deriveStealthPrivateKey as l, scanDepositNoteData as m, recoverStealthSharedSecret as r, scanAnnouncement as s };
