// Built-in BNB networks only. Endpoints from BNB Chain official docs,
// chain IDs verified live 2026-12-29 (docs/spikes/platform.md V3).
// Tier 1: RPC goes through the background worker only. Tier 3 reroutes
// every request through the Nym mixFetch offscreen host.
export interface ChainConfig {
  chainId: number;
  name: string;
  rpcUrl: string;
  explorer: string;
  testnet: boolean;
}

export const CHAINS: Record<number, ChainConfig> = {
  56: {
    chainId: 56,
    name: 'BNB Chain',
    rpcUrl: 'https://bsc-dataseed.bnbchain.org',
    explorer: 'https://bscscan.com',
    testnet: false,
  },
  97: {
    chainId: 97,
    name: 'BNB Chain testnet',
    rpcUrl: 'https://bsc-testnet-dataseed.bnbchain.org',
    explorer: 'https://testnet.bscscan.com',
    testnet: true,
  },
};

export type Transport = (url: string, init: { method: string; headers: Record<string, string>; body: string }) =>
  Promise<{ status: number; text: string }>;

export async function rpc(
  chainId: number,
  method: string,
  params: unknown[] = [],
  transport?: Transport,
): Promise<unknown> {
  const chain = CHAINS[chainId];
  if (!chain) throw new Error(`Unsupported chain ${chainId}`);
  const init = {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  };
  const text = transport
    ? (await transport(chain.rpcUrl, init)).text
    : await (await fetch(chain.rpcUrl, init)).text();
  const json = JSON.parse(text) as { result?: unknown; error?: { message?: string } };
  if (json.error) throw new Error(json.error.message ?? 'RPC error');
  return json.result;
}
