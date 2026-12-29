import { describe, expect, it } from 'vitest';
import { privateKeyToAccount } from 'viem/accounts';
import {
  deriveStealthKeys,
  encodeMetaAddress,
  parseMetaAddress,
  generateStealthAddress,
  checkAnnouncement,
  stealthPrivateKey,
} from './stealth';

const MNEMONIC = 'test test test test test test test test test test test junk';

describe('stealth meta-address', () => {
  it('derives deterministic spending/viewing keys and round-trips st:bnb:', () => {
    const keys = deriveStealthKeys(MNEMONIC);
    const meta = encodeMetaAddress(keys);
    expect(meta.startsWith('st:bnb:0x')).toBe(true);
    const parsed = parseMetaAddress(meta);
    expect(parsed.spendingPub).toEqual(keys.spendingPub);
    expect(parsed.viewingPub).toEqual(keys.viewingPub);
    expect(deriveStealthKeys(MNEMONIC).spendingPub).toEqual(keys.spendingPub);
  });

  it('rejects malformed meta-addresses', () => {
    expect(() => parseMetaAddress('st:bnb:0x1234')).toThrow();
    expect(() => parseMetaAddress('0x1234')).toThrow();
  });
});

describe('ERC-5564 scheme 1 flow', () => {
  it('sender and receiver derive the same one-time address; receiver controls it', () => {
    const keys = deriveStealthKeys(MNEMONIC);
    const meta = parseMetaAddress(encodeMetaAddress(keys));
    const ephemeral = new Uint8Array(32).fill(3);
    const sent = generateStealthAddress(meta, ephemeral);
    const found = checkAnnouncement(keys, sent.ephemeralPub, sent.viewTag);
    expect(found).not.toBeNull();
    expect(found!.stealthAddress).toBe(sent.stealthAddress);
    const priv = stealthPrivateKey(keys, sent.ephemeralPub);
    expect(privateKeyToAccount(priv).address).toBe(sent.stealthAddress);
  });

  it('each payment gets a fresh address', () => {
    const keys = deriveStealthKeys(MNEMONIC);
    const meta = parseMetaAddress(encodeMetaAddress(keys));
    const a = generateStealthAddress(meta, new Uint8Array(32).fill(3));
    const b = generateStealthAddress(meta, new Uint8Array(32).fill(4));
    expect(a.stealthAddress).not.toBe(b.stealthAddress);
  });

  it('wrong view tag or wrong keys do not match', () => {
    const keys = deriveStealthKeys(MNEMONIC);
    const meta = parseMetaAddress(encodeMetaAddress(keys));
    const sent = generateStealthAddress(meta, new Uint8Array(32).fill(3));
    expect(checkAnnouncement(keys, sent.ephemeralPub, (sent.viewTag + 1) % 256)).toBeNull();
    const other = deriveStealthKeys('legal winner thank year wave sausage worth useful legal winner thank yellow');
    expect(checkAnnouncement(other, sent.ephemeralPub, sent.viewTag)).toBeNull();
  });
});
