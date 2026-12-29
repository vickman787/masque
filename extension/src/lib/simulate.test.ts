import { describe, expect, it } from 'vitest';
import { assessSimulation, parseSimulation } from './simulate';

const STRANGER = '0x1111111111111111111111111111111111111111';
const TOKEN = '0x2222222222222222222222222222222222222222';
const ROUTER = '0x3333333333333333333333333333333333333333';
const ATTACKER = '0x4444444444444444444444444444444444444444';
const transferLog = (from: string, to: string, value: bigint) => ({
  address: TOKEN,
  topics: [
    '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',
    `0x${from.slice(2).padStart(64, '0')}`,
    `0x${to.slice(2).padStart(64, '0')}`,
  ],
  data: `0x${value.toString(16).padStart(64, '0')}`,
});

describe('eth_simulateV1 parsing (FIX 3)', () => {
  it('swap fixture: send token, receive BNB', () => {
    const sim = parseSimulation({
      blocks: [{ calls: [{ status: '0x1', logs: [transferLog(STRANGER, ROUTER, 10n ** 18n)] }] }],
    }, STRANGER);
    expect(sim.ok).toBe(true);
    expect(sim.tokenOut).toEqual([{ token: TOKEN, to: ROUTER, amount: (10n ** 18n).toString() }]);
  });

  it('drainer fixture: whole token balance leaves to attacker, high risk', () => {
    const sim = parseSimulation({
      blocks: [{ calls: [{ status: '0x1', logs: [transferLog(STRANGER, ATTACKER, 1000n * 10n ** 18n)] }] }],
    }, STRANGER);
    const verdict = assessSimulation(sim, { to: ROUTER, strangerTokenBalances: { [TOKEN]: (1000n * 10n ** 18n).toString() } });
    expect(verdict.highRisk).toBe(true);
    expect(verdict.reasons.join(' ')).toMatch(/90%|not the contract/);
  });

  it('plain BNB send: no token movement, not high risk', () => {
    const sim = parseSimulation({ blocks: [{ calls: [{ status: '0x1', logs: [] }] }] }, STRANGER);
    expect(assessSimulation(sim, { to: ROUTER, strangerTokenBalances: {} }).highRisk).toBe(false);
  });

  it('failed simulation is high risk', () => {
    const sim = parseSimulation({ blocks: [{ calls: [{ status: '0x0', logs: [] }] }] }, STRANGER);
    expect(sim.ok).toBe(false);
    expect(assessSimulation(sim, { to: ROUTER, strangerTokenBalances: {} }).highRisk).toBe(true);
  });
});
