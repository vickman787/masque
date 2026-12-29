// Keyring: BIP-39 seed encrypted at rest with AES-GCM.
// Key from password (PBKDF2-HMAC-SHA256, 600k iterations) or from a
// WebAuthn PRF output (raw 32-byte key). Seed never leaves the background.
import { generateMnemonic, mnemonicToSeedSync, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import { mnemonicToAccount, type HDAccount } from 'viem/accounts';

export interface Vault {
  version: 1;
  method: 'password' | 'prf';
  kdf: { name: 'PBKDF2' | 'raw'; iterations?: number; salt: string };
  iv: string;
  data: string;
}

const PBKDF2_ITERATIONS = 600_000;

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function createMnemonic(): string {
  return generateMnemonic(wordlist, 128);
}

export function isValidMnemonic(phrase: string): boolean {
  return validateMnemonic(phrase.trim().toLowerCase(), wordlist);
}

async function passwordKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function rawKey(bytes: Uint8Array): Promise<CryptoKey> {
  // PRF output is already high-entropy; hash to a uniform 256-bit key.
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

async function encryptWith(key: CryptoKey, mnemonic: string): Promise<{ iv: string; data: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, new TextEncoder().encode(mnemonic));
  return { iv: b64(iv), data: b64(new Uint8Array(cipher)) };
}

async function decryptWith(key: CryptoKey, vault: Vault): Promise<string> {
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: unb64(vault.iv) as BufferSource },
    key,
    unb64(vault.data) as BufferSource,
  );
  return new TextDecoder().decode(plain);
}

export async function encryptVaultWithPassword(mnemonic: string, password: string): Promise<Vault> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await passwordKey(password, salt);
  const { iv, data } = await encryptWith(key, mnemonic);
  return { version: 1, method: 'password', kdf: { name: 'PBKDF2', iterations: PBKDF2_ITERATIONS, salt: b64(salt) }, iv, data };
}

export async function decryptVaultWithPassword(vault: Vault, password: string): Promise<string> {
  const key = await passwordKey(password, unb64(vault.kdf.salt));
  return decryptWith(key, vault);
}

export async function encryptVaultWithKey(mnemonic: string, prfOutput: Uint8Array): Promise<Vault> {
  const key = await rawKey(prfOutput);
  const { iv, data } = await encryptWith(key, mnemonic);
  return { version: 1, method: 'prf', kdf: { name: 'raw', salt: '' }, iv, data };
}

export async function decryptVaultWithKey(vault: Vault, prfOutput: Uint8Array): Promise<string> {
  return decryptWith(await rawKey(prfOutput), vault);
}

/** Main wallet: m/44'/60'/0'/0/0. Never returned to a dapp. */
export function deriveMain(mnemonic: string): HDAccount {
  return mnemonicToAccount(mnemonic, { path: "m/44'/60'/0'/0/0" });
}

/** Stranger i: m/44'/60'/7'/0/i, a branch no standard wallet uses. */
export function deriveStranger(mnemonic: string, index: number): HDAccount {
  return mnemonicToAccount(mnemonic, { path: `m/44'/60'/7'/0/${index}` });
}

export function seedBytes(mnemonic: string): Uint8Array {
  return mnemonicToSeedSync(mnemonic);
}
