// Zama confidential vault (Tier 5): shield USDCMock into cUSDCMock on
// BSC testnet so the balance is encrypted on-chain (ERC-7984).
// Addresses spike-verified by eth_call 2026-12-29 (docs/spikes/platform.md V11).
// SDK is lazy-loaded; its WASM/worker needs the same CSP care as Nym.
import { createPublicClient, createWalletClient, http, parseUnits, type Address } from 'viem';
import type { HDAccount } from 'viem/accounts';

export const ZAMA_BSC_TESTNET = {
  chainId: 97,
  registry: '0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43' as Address,
  usdcMock: '0xf468c93b4f9c5fc72698d0674b7c5c61ced124dc' as Address,
  cUsdcMock: '0xbD875FBC6048461f703691793049Da082CeF9e78' as Address,
  relayerUrl: 'https://relayer.testnet.zama.org',
  rpcUrl: 'https://bsc-testnet-dataseed.bnbchain.org',
  decimals: 6,
} as const;

export function validateShieldAmount(amount: string): bigint {
  let value: bigint;
  try {
    value = parseUnits(amount, ZAMA_BSC_TESTNET.decimals);
  } catch {
    throw new Error('Enter a valid USDCMock amount');
  }
  if (value <= 0n) throw new Error('Amount must be positive');
  if (value > (1n << 64n) - 1n) throw new Error('Amount exceeds confidential uint64 range');
  return value;
}

type Transport = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string | undefined },
) => Promise<{ status: number; text: string }>;

async function buildSdk(main: HDAccount, transport?: Transport) {
  const sdk = await import('@zama-fhe/sdk');
  const viemAdapter = await import('@zama-fhe/sdk/viem');
  const { web } = await import('@zama-fhe/sdk/web');
  const chain = {
    id: 97,
    name: 'BNB Chain testnet',
    nativeCurrency: { name: 'BNB', symbol: 'tBNB', decimals: 18 },
    rpcUrls: { default: { http: [ZAMA_BSC_TESTNET.rpcUrl] } },
  } as const;
  const fetchFn = transport
    ? async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const res = await transport(url, {
          method: init?.method ?? 'POST',
          headers: { 'content-type': 'application/json' },
          body: typeof init?.body === 'string' ? init.body : undefined,
        });
        return new Response(res.text, { status: res.status, headers: { 'content-type': 'application/json' } });
      }
    : undefined;
  const publicClient = createPublicClient({ chain, transport: http(ZAMA_BSC_TESTNET.rpcUrl, fetchFn ? { fetchFn } : undefined) });
  const walletClient = createWalletClient({ account: main, chain, transport: http(ZAMA_BSC_TESTNET.rpcUrl, fetchFn ? { fetchFn } : undefined) });
  const config = viemAdapter.createConfig({
    chains: [sdk.bscTestnet],
    relayers: { [sdk.bscTestnet.id]: web() },
    publicClient: publicClient as never,
    walletClient: walletClient as never,
  } as never);
  return new sdk.ZamaSDK(config);
}

export async function shieldToVault(
  main: HDAccount,
  amount: string,
  transport?: Transport,
): Promise<{ txHash?: string | undefined }> {
  const value = validateShieldAmount(amount);
  const zama = await buildSdk(main, transport);
  try {
    const wrapped = zama.createWrappedToken(ZAMA_BSC_TESTNET.cUsdcMock);
    const result = await wrapped.shield(value as never);
    return { txHash: (result as { txHash?: string | undefined })?.txHash };
  } finally {
    zama.dispose();
  }
}

export async function vaultBalance(
  main: HDAccount,
  transport?: Transport,
): Promise<{ encryptedHandle: string }> {
  const zama = await buildSdk(main, transport);
  try {
    const token = zama.createToken(ZAMA_BSC_TESTNET.cUsdcMock);
    const handle = await token.confidentialBalanceOf(main.address as never);
    return { encryptedHandle: String(handle) };
  } finally {
    zama.dispose();
  }
}
