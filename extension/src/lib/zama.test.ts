import { describe, expect, it } from 'vitest';
import { ZAMA_BSC_TESTNET, validateShieldAmount } from './zama';

describe('Zama vault config (BSC testnet)', () => {
  it('matches spike-verified addresses', () => {
    expect(ZAMA_BSC_TESTNET.chainId).toBe(97);
    expect(ZAMA_BSC_TESTNET.registry).toBe('0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43');
    expect(ZAMA_BSC_TESTNET.usdcMock).toBe('0xf468c93b4f9c5fc72698d0674b7c5c61ced124dc');
    expect(ZAMA_BSC_TESTNET.cUsdcMock).toBe('0xbD875FBC6048461f703691793049Da082CeF9e78');
    expect(ZAMA_BSC_TESTNET.relayerUrl).toBe('https://relayer.testnet.zama.org');
  });

  it('shield amount must be positive and within uint64 confidential units', () => {
    expect(validateShieldAmount('10')).toBe(10_000_000n); // 6 decimals
    expect(() => validateShieldAmount('0')).toThrow();
    expect(() => validateShieldAmount('-1')).toThrow();
    expect(() => validateShieldAmount('abc')).toThrow();
  });
});
