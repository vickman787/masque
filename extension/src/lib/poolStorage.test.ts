import { describe, expect, it } from 'vitest';
import { EncryptedPoolStorage, type KeyValueStore } from './poolStorage';

function fakeStore(): KeyValueStore & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return {
    data,
    async get(key) { return data.get(key) ?? null; },
    async set(key, value) { data.set(key, value); },
    async delete(key) { data.delete(key); },
    async clear() { data.clear(); },
  };
}

const KEY = new Uint8Array(32).fill(7);
const OTHER = new Uint8Array(32).fill(9);

describe('encrypted pool storage', () => {
  it('round-trips values and hides plaintext at rest', async () => {
    const store = fakeStore();
    const storage = new EncryptedPoolStorage(store, KEY, 'sepolia');
    await storage.set('notes', { secret: 'note-secret-value', n: 3 });
    const raw = JSON.stringify([...store.data.values()]);
    expect(raw).not.toContain('note-secret-value');
    await expect(storage.get('notes')).resolves.toEqual({ secret: 'note-secret-value', n: 3 });
  });

  it('namespaces by chain and returns null for missing keys', async () => {
    const store = fakeStore();
    const a = new EncryptedPoolStorage(store, KEY, 'sepolia');
    const b = new EncryptedPoolStorage(store, KEY, 'bnb');
    await a.set('notes', [1]);
    await expect(b.get('notes')).resolves.toBeNull();
    await expect(a.get('missing')).resolves.toBeNull();
  });

  it('wrong key cannot read', async () => {
    const store = fakeStore();
    await new EncryptedPoolStorage(store, KEY, 'sepolia').set('notes', { x: 1 });
    await expect(new EncryptedPoolStorage(store, OTHER, 'sepolia').get('notes')).rejects.toThrow();
  });

  it('delete and clear remove only this namespace', async () => {
    const store = fakeStore();
    const a = new EncryptedPoolStorage(store, KEY, 'sepolia');
    const b = new EncryptedPoolStorage(store, KEY, 'bnb');
    await a.set('notes', [1]);
    await b.set('notes', [2]);
    await a.delete('notes');
    await expect(a.get('notes')).resolves.toBeNull();
    await expect(b.get('notes')).resolves.toEqual([2]);
    await b.clear();
    await expect(b.get('notes')).resolves.toBeNull();
  });
});
