// ERC-5564 stealth addresses, scheme 1 (secp256k1).
// Shared-secret hashing uses the 33-byte compressed point encoding
// (ScopeLift variant; see docs/spikes/platform.md V8 for the ambiguity
// across implementations). Announcer/registry are the canonical
// contracts, code-confirmed on BSC 56 and 97 on 2026-12-29.
import { secp256k1 } from '@noble/curves/secp256k1.js';
import { getAddress, keccak256, toHex, type Address, type Hex } from 'viem';
import { deriveStranger } from './keyring';

export const ANNOUNCER = '0x55649E01B5Df198D18D95b5cc5051630cfD45564' as Address;
export const REGISTRY = '0x6538E6bf4B0eBd30A8Ea093027Ac2422ce5d6538' as Address;
export const SCHEME_ID = 1n;

export interface StealthKeys {
  spendingPriv: Uint8Array;
  viewingPriv: Uint8Array;
  spendingPub: Uint8Array;
  viewingPub: Uint8Array;
}

export interface MetaAddress {
  spendingPub: Uint8Array;
  viewingPub: Uint8Array;
}

/** Spending/viewing keys from dedicated seed branches (indexes reserved). */
export function deriveStealthKeys(mnemonic: string): StealthKeys {
  const spending = deriveStranger(mnemonic, 1000001);
  const viewing = deriveStranger(mnemonic, 1000002);
  const spendingPriv = hexToBytes(spending.getHdKey().privateKey!);
  const viewingPriv = hexToBytes(viewing.getHdKey().privateKey!);
  return {
    spendingPriv,
    viewingPriv,
    spendingPub: secp256k1.getPublicKey(spendingPriv, true),
    viewingPub: secp256k1.getPublicKey(viewingPriv, true),
  };
}

export function encodeMetaAddress(keys: MetaAddress): string {
  return `st:bnb:${toHex(concat(keys.spendingPub, keys.viewingPub))}`;
}

export function parseMetaAddress(meta: string): MetaAddress {
  const m = /^st:(?:bnb|eth):(0x[0-9a-fA-F]{132})$/.exec(meta.trim());
  if (!m) throw new Error('Not a stealth meta-address (expected st:bnb:0x… 66 bytes)');
  const bytes = hexToBytes(m[1] as Hex);
  return { spendingPub: bytes.slice(0, 33), viewingPub: bytes.slice(33, 66) };
}

function sharedSecretHash(priv: Uint8Array, pub: Uint8Array): { hash: Uint8Array; viewTag: number } {
  const shared = secp256k1.getSharedSecret(priv, pub, true); // 33-byte compressed
  const hash = hexToBytes(keccak256(shared));
  return { hash, viewTag: hash[0]! };
}

function addressFromPub(pub: Uint8Array): Address {
  const uncompressed = secp256k1.Point.fromBytes(pub).toBytes(false);
  const hash = keccak256(uncompressed.slice(1));
  return getAddress(`0x${hash.slice(-40)}`);
}

export function generateStealthAddress(
  meta: MetaAddress,
  ephemeralPriv: Uint8Array = secp256k1.utils.randomSecretKey(),
): { stealthAddress: Address; ephemeralPub: Uint8Array; viewTag: number } {
  const ephemeralPub = secp256k1.getPublicKey(ephemeralPriv, true);
  const { hash, viewTag } = sharedSecretHash(ephemeralPriv, meta.viewingPub);
  const stealthPub = secp256k1.Point.fromBytes(meta.spendingPub)
    .add(secp256k1.Point.BASE.multiply(bytesToBigInt(hash)))
    .toBytes(true);
  return { stealthAddress: addressFromPub(stealthPub), ephemeralPub, viewTag };
}

export function checkAnnouncement(
  keys: StealthKeys,
  ephemeralPub: Uint8Array,
  viewTag: number,
): { stealthAddress: Address } | null {
  const { hash, viewTag: expected } = sharedSecretHash(keys.viewingPriv, ephemeralPub);
  if (expected !== viewTag) return null;
  const stealthPub = secp256k1.Point.fromBytes(keys.spendingPub)
    .add(secp256k1.Point.BASE.multiply(bytesToBigInt(hash)))
    .toBytes(true);
  return { stealthAddress: addressFromPub(stealthPub) };
}

export function stealthPrivateKey(keys: StealthKeys, ephemeralPub: Uint8Array): Hex {
  const { hash } = sharedSecretHash(keys.viewingPriv, ephemeralPub);
  const n = secp256k1.Point.CURVE().n;
  const priv = (bytesToBigInt(keys.spendingPriv) + bytesToBigInt(hash)) % n;
  return toHex(priv, { size: 32 });
}

/** Announcer.announce(schemeId, stealthAddress, ephemeralPubKey, metadata) calldata. */
export function announceCalldata(stealthAddress: Address, ephemeralPub: Uint8Array, viewTag: number): Hex {
  // metadata: first byte is the view tag (ERC-5564 convention)
  const selector = keccak256(toHex(new TextEncoder().encode('announce(uint256,address,bytes,bytes)'))).slice(0, 10);
  const word = (v: bigint) => v.toString(16).padStart(64, '0');
  const addr = stealthAddress.slice(2).toLowerCase().padStart(64, '0');
  const eph = toHex(ephemeralPub).slice(2);
  const meta = viewTag.toString(16).padStart(2, '0');
  const pad = (hex: string) => hex.padEnd(Math.ceil(hex.length / 64) * 64, '0');
  const head = word(SCHEME_ID) + addr + word(128n) + word(BigInt(128 + 32 + pad(eph).length / 2));
  const body = word(BigInt(ephemeralPub.length)) + pad(eph) + word(1n) + pad(meta);
  return `${selector}${head}${body}` as Hex;
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a); out.set(b, a.length);
  return out;
}
function hexToBytes(hex: Hex | Uint8Array): Uint8Array {
  if (hex instanceof Uint8Array) return hex;
  const clean = hex.slice(2);
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}
function bytesToBigInt(bytes: Uint8Array): bigint {
  return BigInt(toHex(bytes));
}
