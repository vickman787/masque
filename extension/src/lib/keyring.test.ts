import { describe, expect, it } from 'vitest';
import {
  createMnemonic,
  decryptVaultWithKey,
  decryptVaultWithPassword,
  deriveMain,
  deriveStranger,
  encryptVaultWithKey,
  encryptVaultWithPassword,
  isValidMnemonic,
} from './keyring';

const TEST_MNEMONIC = 'test test test test test test test test test test test junk';

describe('keyring encryption', () => {
  it('round-trips the seed with a password', async () => {
    const vault = await encryptVaultWithPassword(TEST_MNEMONIC, 'correct horse battery staple');
    expect(vault.data).not.toContain('test');
    await expect(decryptVaultWithPassword(vault, 'correct horse battery staple')).resolves.toBe(TEST_MNEMONIC);
  });

  it('rejects a wrong password', async () => {
    const vault = await encryptVaultWithPassword(TEST_MNEMONIC, 'right-password');
    await expect(decryptVaultWithPassword(vault, 'wrong-password')).rejects.toThrow();
  });

  it('uses a fresh salt and IV every time', async () => {
    const a = await encryptVaultWithPassword(TEST_MNEMONIC, 'pw');
    const b = await encryptVaultWithPassword(TEST_MNEMONIC, 'pw');
    expect(a.kdf.salt).not.toBe(b.kdf.salt);
    expect(a.iv).not.toBe(b.iv);
    expect(a.data).not.toBe(b.data);
  });

  it('round-trips with a raw PRF-derived key and rejects another key', async () => {
    const key = crypto.getRandomValues(new Uint8Array(32));
    const other = crypto.getRandomValues(new Uint8Array(32));
    const vault = await encryptVaultWithKey(TEST_MNEMONIC, key);
    await expect(decryptVaultWithKey(vault, key)).resolves.toBe(TEST_MNEMONIC);
    await expect(decryptVaultWithKey(vault, other)).rejects.toThrow();
  });

  it('detects tampered ciphertext', async () => {
    const vault = await encryptVaultWithPassword(TEST_MNEMONIC, 'pw');
    const tampered = { ...vault, data: vault.data.replace(/.$/, vault.data.endsWith('A') ? 'B' : 'A') };
    await expect(decryptVaultWithPassword(tampered, 'pw')).rejects.toThrow();
  });
});

describe('derivation', () => {
  it('generates a valid 12-word mnemonic', () => {
    const m = createMnemonic();
    expect(m.split(' ')).toHaveLength(12);
    expect(isValidMnemonic(m)).toBe(true);
    expect(isValidMnemonic('not a real phrase at all no no no no no no')).toBe(false);
  });

  it('main wallet is m/44\'/60\'/0\'/0/0 and strangers use the 7\' branch', () => {
    const main = deriveMain(TEST_MNEMONIC);
    // Well-known Hardhat account #0 for this test mnemonic.
    expect(main.address).toBe('0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266');
    const s0 = deriveStranger(TEST_MNEMONIC, 0);
    const s1 = deriveStranger(TEST_MNEMONIC, 1);
    expect(s0.address).not.toBe(main.address);
    expect(s1.address).not.toBe(s0.address);
    expect(deriveStranger(TEST_MNEMONIC, 0).address).toBe(s0.address);
  });
});
