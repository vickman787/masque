import { describe, expect, it } from 'vitest';
import { deriveMain } from './keyring';
import {
  BNB_POOL,
  NATIVE_ASSET,
  SEPOLIA_POOL,
  buildSecretDerivationPayload,
  deriveProtocolKeys,
  fundSteps,
  validateFundAmount,
} from './pools';

const TEST_MNEMONIC = 'test test test test test test test test test test test junk';

describe('pool configs (official deployments, spike V4/V5)', () => {
  it('Sepolia uses the SDK built-in deployment and dev ASP/relayer', () => {
    expect(SEPOLIA_POOL.chainId).toBe(11155111);
    expect(SEPOLIA_POOL.aspUrl).toBe('https://api-dev.0xbow.io');
    expect(SEPOLIA_POOL.relayers[0]?.url).toContain('relayer-v2-testing');
    expect(SEPOLIA_POOL.deployment.poolAddress).toBe('0x4DECEef285a24CA05999870887C895042731D7cB');
  });

  it('BNB mainnet uses the documented production deployment', () => {
    expect(BNB_POOL.chainId).toBe(56);
    expect(BNB_POOL.aspUrl).toBe('https://api-v2.0xbow.io');
    expect(BNB_POOL.deployment.poolAddress).toBe('0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed');
    expect(BNB_POOL.deployment.entrypointAddress).toBe('0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3');
    expect(BNB_POOL.minNative).toBe(20_000_000_000_000_000n); // 0.02 BNB
  });

  it('native asset placeholder matches the SDK convention', () => {
    expect(NATIVE_ASSET).toBe('0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee');
  });
});

describe('protocol key derivation', () => {
  it('payload is the canonical SecretDerivation typed data', () => {
    const main = deriveMain(TEST_MNEMONIC);
    const payload = buildSecretDerivationPayload(main.address);
    expect(payload.primaryType).toBe('SecretDerivation');
    expect(payload.domain.name).toBe('Standardized Secret Derivation');
    expect(payload.message.addressHash).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it('same main wallet derives the same protocol keys every time', async () => {
    const main = deriveMain(TEST_MNEMONIC);
    const a = await deriveProtocolKeys(main);
    const b = await deriveProtocolKeys(main);
    expect(a.viewingPublicKey).toBe(b.viewingPublicKey);
    expect(a.privateNullifyingKey).toBe(b.privateNullifyingKey);
    expect(a.revocableKeyIndex).toBe('0x0');
  }, 30_000);
});

describe('funding validation and steps', () => {
  it('rejects below-minimum BNB mainnet funding, accepts the minimum', () => {
    expect(validateFundAmount(BNB_POOL, 10_000_000_000_000_000n)).toMatch(/minimum/i);
    expect(validateFundAmount(BNB_POOL, 20_000_000_000_000_000n)).toBeNull();
  });

  it('p06 steps run deposit -> approved -> relayed -> ready', () => {
    expect(fundSteps('deposited').map((s) => s.state)).toEqual(['done', 'now', 'todo', 'todo']);
    expect(fundSteps('approved').map((s) => s.state)).toEqual(['done', 'done', 'now', 'todo']);
    expect(fundSteps('ready').map((s) => s.state)).toEqual(['done', 'done', 'done', 'done']);
  });
});
