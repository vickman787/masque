// eth_simulateV1 preview parsing and risk assessment (FIX 3).
// Never show a "you receive" number that was not simulated.
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

export interface TokenMove { token: string; to: string; amount: string }
export interface Simulation {
  ok: boolean;
  tokenOut: TokenMove[];
  tokenIn: TokenMove[];
}

interface SimLog { address: string; topics: string[]; data: string }
interface SimResult { blocks?: { calls?: { status?: string; logs?: SimLog[] }[] }[] }

const topicAddress = (topic: string) => `0x${topic.slice(-40)}`.toLowerCase();

export function parseSimulation(result: SimResult, stranger: string): Simulation {
  const call = result.blocks?.[0]?.calls?.[0];
  const sim: Simulation = { ok: call?.status === '0x1', tokenOut: [], tokenIn: [] };
  for (const log of call?.logs ?? []) {
    if (log.topics[0]?.toLowerCase() !== TRANSFER_TOPIC || log.topics.length < 3) continue;
    const from = topicAddress(log.topics[1]!);
    const to = topicAddress(log.topics[2]!);
    const amount = BigInt(log.data || '0x0').toString();
    if (from === stranger.toLowerCase()) sim.tokenOut.push({ token: log.address, to, amount });
    if (to === stranger.toLowerCase()) sim.tokenIn.push({ token: log.address, to: from, amount });
  }
  return sim;
}

export function assessSimulation(
  sim: Simulation,
  ctx: { to: string; strangerTokenBalances: Record<string, string> },
): { highRisk: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!sim.ok) reasons.push('Simulation failed: this call would revert or drain');
  for (const move of sim.tokenOut) {
    const balance = BigInt(ctx.strangerTokenBalances[move.token] ?? ctx.strangerTokenBalances[move.token.toLowerCase()] ?? '0');
    if (balance > 0n && BigInt(move.amount) * 10n > balance * 9n) {
      reasons.push('More than 90% of a token balance leaves the stranger');
    }
    if (move.to.toLowerCase() !== ctx.to.toLowerCase()) {
      reasons.push('A token leaves to an address that is not the contract called');
    }
  }
  return { highRisk: reasons.length > 0, reasons };
}

export function simulateParams(from: string, tx: { to?: string; data?: string; value?: string }) {
  return [{
    blockStateCalls: [{
      calls: [{ from, to: tx.to, data: tx.data ?? '0x', value: tx.value ?? '0x0' }],
    }],
    traceTransfers: true,
    validation: false,
  }, 'latest'];
}
