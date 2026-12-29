// Encrypted-at-rest storage for Privacy Pools note state.
// Values are AES-GCM encrypted with a seed-derived key before they reach
// chrome.storage.local; plaintext note secrets never sit at rest.
import { decryptVaultWithKey, encryptVaultWithKey, type Vault } from './keyring';

export interface KeyValueStore {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  clear(): Promise<void>;
}

/** chrome.storage.local backed store (extension contexts only). */
export function chromeStore(): KeyValueStore {
  return {
    async get(key) {
      const out = await chrome.storage.local.get(key);
      return out[key] ?? null;
    },
    async set(key, value) {
      await chrome.storage.local.set({ [key]: value });
    },
    async delete(key) {
      await chrome.storage.local.remove(key);
    },
    async clear() {
      const all = await chrome.storage.local.get(null);
      const keys = Object.keys(all).filter((k) => k.startsWith('masque-pool:'));
      if (keys.length) await chrome.storage.local.remove(keys);
    },
  };
}

export class EncryptedPoolStorage {
  constructor(
    private store: KeyValueStore,
    private key: Uint8Array,
    private namespace: string,
  ) {}

  private fullKey(key: string): string {
    return `masque-pool:${this.namespace}:${key}`;
  }

  async get<T>(key: string): Promise<T | null> {
    const raw = await this.store.get(this.fullKey(key));
    if (raw == null) return null;
    const plain = await decryptVaultWithKey(raw as Vault, this.key);
    return JSON.parse(plain) as T;
  }

  async set<T>(key: string, value: T): Promise<void> {
    const vault = await encryptVaultWithKey(JSON.stringify(value), this.key);
    await this.store.set(this.fullKey(key), vault);
    const index = (await this.get<string[]>('__index')) ?? [];
    if (!index.includes(key)) await this.store.set(this.fullKey('__index'),
      await encryptVaultWithKey(JSON.stringify([...index, key]), this.key));
  }

  async delete(key: string): Promise<void> {
    await this.store.delete(this.fullKey(key));
  }

  async clear(): Promise<void> {
    const index = (await this.get<string[]>('__index')) ?? [];
    for (const key of index) await this.store.delete(this.fullKey(key));
    await this.store.delete(this.fullKey('__index'));
  }
}
