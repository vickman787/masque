// Privacy Pools v2 integration (Tier 2).
// Sepolia first for development; BNB mainnet only for the final tiny demo
// after exact-amount approval. Addresses/endpoints from the official
// deployment docs, verified in docs/spikes/privacy-pools.md (V4/V5).
import { createPublicClient, createWalletClient, http, keccak256, toBytes, type Address, type Hex } from 'viem';
import type { HDAccount } from 'viem/accounts';

export const NATIVE_ASSET = '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee' as Address;

export interface PoolConfig {
  chainId: number;
  name: string;
  rpcUrl: string;
  aspUrl: string;
  deployment: {
    poolAddress: Address;
    entrypointAddress: Address;
    keystoreAddress: Address;
    aspRegistryAddress: Address;
    relaySwapsAddress: Address;
  };
  deploymentBlock?: Hex;
  relayers: {
    url: string;
    name: string;
    chainId: number;
    chainType: 'evm';
    status: 'active';
    address: Address;
    processorAddress: Address;
  }[];
  minNative: bigint;
}

export const SEPOLIA_POOL: PoolConfig = {
  chainId: 11155111,
  name: 'Sepolia (Privacy Pools dev)',
  rpcUrl: 'https://ethereum-sepolia-rpc.publicnode.com',
  aspUrl: 'https://api-dev.0xbow.io',
  deployment: {
    poolAddress: '0x4DECEef285a24CA05999870887C895042731D7cB',
    entrypointAddress: '0x3191ED61Bc961667f368600caf147F08CffA2559',
    keystoreAddress: '0x5b8883a2F8339560d8ebFeaabf93Ce4e7056c4cA',
    aspRegistryAddress: '0x836aCbf56832FD11492E4a4ba1BA40F6e361df66',
    relaySwapsAddress: '0x0000000000000000000000000000000000000000',
  },
  relayers: [{
    url: 'https://relayer-v2-testing-149184580131.us-east1.run.app',
    name: '0xBow Relayer (testing)',
    chainId: 11155111,
    chainType: 'evm',
    status: 'active',
    address: '0x4Ba5fF376865b370790A56276C63e7984DCFf1f7',
    processorAddress: '0x762665Dc7aAeeA25DC1759AEBef1F61730497f6e',
  }],
  deploymentBlock: '0xa72e35', // 10956341
  minNative: 0n, // Sepolia minimum read live from Entrypoint before depositing
};

export const BNB_POOL: PoolConfig = {
  chainId: 56,
  name: 'BNB Chain (Privacy Pools production)',
  rpcUrl: 'https://bsc-dataseed.bnbchain.org',
  aspUrl: 'https://api-v2.0xbow.io',
  deployment: {
    poolAddress: '0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed',
    entrypointAddress: '0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3',
    keystoreAddress: '0x6E463391c79b7e1A88eF26E0B023f9A6C9938a71',
    aspRegistryAddress: '0x259C0BEa1d783c202509BD3b2688d23b8AEf58B0',
    relaySwapsAddress: '0xd0395c08DD8eA7671a7A65bDca8E473e8E8260a8',
  },
  deploymentBlock: '0x71e5c40', // Keystore block 119401440
  relayers: [{
    url: 'https://relayer-v2-prod-149184580131.us-east1.run.app',
    name: '0xBow Relayer',
    chainId: 56,
    chainType: 'evm',
    status: 'active',
    address: '0x9e2f1B234953F46c6091636290E9035618EA3C07',
    processorAddress: '0x01a8Fa4dbb60187aD8d3c3d08E7Fb8C14198A461',
  }],
  minNative: 20_000_000_000_000_000n, // 0.02 BNB, official minimum
};

export function validateFundAmount(config: PoolConfig, amountWei: bigint): string | null {
  if (amountWei <= 0n) return 'Amount must be above zero';
  if (config.minNative > 0n && amountWei < config.minNative) {
    return `Below the pool minimum of ${Number(config.minNative) / 1e18} BNB`;
  }
  return null;
}

export type FundStage = 'deposited' | 'approved' | 'relayed' | 'ready';
export function fundSteps(stage: FundStage): { label: string; state: 'done' | 'now' | 'todo' }[] {
  const order: FundStage[] = ['deposited', 'approved', 'relayed', 'ready'];
  const labels = ['Deposited to the pool', 'Deposit approved', 'Relayed withdrawal (ZK proof)', 'Ready to use'];
  const idx = order.indexOf(stage);
  return labels.map((label, i) => ({
    label,
    state: stage === 'ready' || i <= idx ? 'done' : i === idx + 1 ? 'now' : 'todo',
  }));
}

/** Canonical EIP-712 payload (docs: rotate-revocable-key / derive-keys). */
export function buildSecretDerivationPayload(address: Address) {
  return {
    domain: {
      name: 'Standardized Secret Derivation',
      version: '1',
      verifyingContract: '0x0000000000000000000000000000000000000000' as Address,
      salt: keccak256(toBytes('TODO-privacy-pools-v2')), // APP_IDENTIFIER in SDK 1.1.0
    },
    types: {
      SecretDerivation: [
        { name: 'purpose', type: 'string' },
        { name: 'addressHash', type: 'bytes32' },
      ],
    },
    primaryType: 'SecretDerivation' as const,
    message: {
      purpose:
        'This signature is used to deterministically derive application-specific secrets from your master seed. It is not a transaction and will not cost any gas.',
      addressHash: keccak256(toBytes(address)),
    },
  };
}

export async function deriveProtocolKeys(main: HDAccount) {
  const { CryptoService } = await import('@privacy-pools-v2/evm-sdk');
  const payload = buildSecretDerivationPayload(main.address);
  const signature = await main.signTypedData(payload);
  const keys = new CryptoService().deriveKeysFromSignature({
    signature,
    signerAddress: main.address,
    addressHash: payload.message.addressHash,
    revocableKeyIndex: '0x0',
  });
  return { ...keys, revocableKeyIndex: '0x0' as Hex };
}

/**
 * Build a PoolSession for the main wallet. Lazy SDK import keeps the
 * 87 MB SDK (snarkjs/circom) out of the initial bundle; it loads only
 * when the user funds privately. Circuit artifacts come from IPFS with
 * the SDK manifest digests checked; Tier 3 routes this through mixFetch.
 */
// SDK 1.1.0 manifest digests lack the 0x prefix its own validator
// requires (found live Dec 29); prefix every *Sha256 field.
export function prefixManifest(manifest: Record<string, Record<string, string>>) {
  return Object.fromEntries(Object.entries(manifest).map(([name, entry]) => [
    name,
    Object.fromEntries(Object.entries(entry).map(([k, v]) => [
      k, k.endsWith('Sha256') && !v.startsWith('0x') ? `0x${v}` : v,
    ])),
  ]));
}

export type PoolTransport = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string | undefined; binary?: boolean },
) => Promise<{ status: number; text: string }>;

export async function buildSession(
  config: PoolConfig,
  main: HDAccount,
  storageKey?: Uint8Array,
  transport?: PoolTransport,
) {
  const sdk = await import('@privacy-pools-v2/evm-sdk');
  const protocolKeys = await deriveProtocolKeys(main);
  const walletClient = createWalletClient({
    account: main,
    transport: http(config.rpcUrl, transport ? {
      fetchFn: async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const res = await transport(url, {
          method: init?.method ?? 'POST',
          headers: { 'content-type': 'application/json' },
          body: typeof init?.body === 'string' ? init.body : undefined,
        });
        return new Response(res.text, { status: res.status, headers: { 'content-type': 'application/json' } });
      },
    } : undefined),
    chain: {
      id: config.chainId,
      name: config.name,
      nativeCurrency: { name: 'BNB', symbol: 'BNB', decimals: 18 },
      rpcUrls: { default: { http: [config.rpcUrl] } },
    },
  });
  // Relayer signer/processor come from the relayer's own /v1/details,
  // never hand-copied (live Sepolia relay differs from the quickstart).
  const relayers = [];
  for (const r of config.relayers) {
    const detailsUrl = `${r.url}/v1/details/evm/${config.chainId}`;
    let details: unknown;
    if (transport) {
      const res = await transport(detailsUrl, { method: 'GET', headers: {} });
      if (res.status !== 200) throw new Error(`Relayer details failed: ${res.status}`);
      details = JSON.parse(res.text);
    } else {
      const res = await fetch(detailsUrl);
      if (!res.ok) throw new Error(`Relayer details failed: ${res.status}`);
      details = await res.json();
    }
    relayers.push(sdk.relayerInfoFromDetails({ url: r.url, name: r.name, status: 'active' }, details as never));
  }
  const builder = sdk.PoolSessionBuilder.fromConfig({
    chainId: config.chainId,
    rpcUrl: config.rpcUrl,
    ownerAddress: main.address,
    deployment: config.deployment,
    ...(config.deploymentBlock ? { deploymentBlock: config.deploymentBlock } : {}),
    protocolKeys,
    aspUrl: config.aspUrl,
    relayers,
    // SDK bundles its own viem; runtime shape is identical, types are not.
    walletInteractor: { type: 'viem', walletClient: walletClient as never },
    // ipfs.io 403s some networks (found live Dec 29); pinata/filebase first.
    circuitGatewayUrls: ['https://gateway.pinata.cloud/ipfs', 'https://ipfs.filebase.io/ipfs', ...sdk.DEFAULT_IPFS_GATEWAY_URLS],
    circuitManifest: prefixManifest(sdk.DEFAULT_CIRCUIT_MANIFEST) as never,
  });
  if (transport) {
    const { RoutedHttpClient } = await import('./poolHttp');
    builder.withHttpClient(new RoutedHttpClient(transport) as never);
    const fetchFn = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const res = await transport(url, {
        method: init?.method ?? 'POST',
        headers: { 'content-type': 'application/json' },
        body: typeof init?.body === 'string' ? init.body : undefined,
      });
      return new Response(res.text, { status: res.status, headers: { 'content-type': 'application/json' } });
    };
    const publicClient = createPublicClient({
      transport: http(config.rpcUrl, { fetchFn }),
      chain: {
        id: config.chainId,
        name: config.name,
        nativeCurrency: { name: 'BNB', symbol: 'BNB', decimals: 18 },
        rpcUrls: { default: { http: [config.rpcUrl] } },
      },
    });
    builder.withRpcInteractor(new sdk.ViemRPCInteractor({ publicClient: publicClient as never }) as never);
  }
  if (storageKey) {
    const { EncryptedPoolStorage, chromeStore } = await import('./poolStorage');
    builder.withStorageService(
      new EncryptedPoolStorage(chromeStore(), storageKey, String(config.chainId)) as never,
    );
  }
  const session = await builder.create();
  return session;
}

export interface FundResult {
  stage: FundStage;
  depositTx?: string;
  withdrawTx?: string;
  activeNotes: number;
  pendingNotes: number;
}

/**
 * Fund a stranger: register keystore if needed, deposit from main, then
 * if an ACTIVE note is available, relayed-withdraw to the stranger.
 * ASP approval can take up to 7 days, so a fresh deposit usually stops
 * at 'deposited' and completes on a later visit via completeFunding().
 */
export async function fundStranger(
  config: PoolConfig,
  main: HDAccount,
  strangerAddress: Address,
  amountWei: bigint,
  storageKey?: Uint8Array,
  transport?: PoolTransport,
): Promise<FundResult> {
  const invalid = validateFundAmount(config, amountWei);
  if (invalid) throw new Error(invalid);
  const session = await buildSession(config, main, storageKey, transport);
  if (!(await session.isKeystoreRegistered())) {
    await session.registerKeystore();
  }
  const receipt = await session.deposit({
    tokenId: NATIVE_ASSET,
    value: ('0x' + amountWei.toString(16)) as Hex,
  });
  const done = await completeFunding(session, strangerAddress, amountWei);
  return { ...done, depositTx: receipt.txHash };
}

export async function completeFunding(
  session: Awaited<ReturnType<typeof buildSession>>,
  strangerAddress: Address,
  amountWei: bigint,
): Promise<FundResult> {
  await session.discoverNotes();
  const account = await session.exportAccount();
  const active = account.notes.filter((n: { status: string }) => n.status === 'ACTIVE');
  const pending = account.notes.filter((n: { status: string }) => n.status === 'PENDING');
  if (active.length === 0) {
    return { stage: 'deposited', activeNotes: 0, pendingNotes: pending.length };
  }
  const note = active[0] as { commitment: Hex };
  const prepared = await session.prepareWithdraw({
    inputCommitments: [note.commitment],
    amount: ('0x' + amountWei.toString(16)) as Hex,
    tokenId: NATIVE_ASSET,
    recipientAddress: strangerAddress,
  });
  const options = (prepared as { relayerOptions?: unknown[]; relayOptions?: unknown[] });
  const option = (options.relayerOptions ?? options.relayOptions)?.[0];
  if (!option) throw new Error('Relayer returned no withdrawal option');
  const result = await session.relayWithdraw(option as never);
  return {
    stage: 'ready',
    withdrawTx: (result as { txHash: string }).txHash,
    activeNotes: active.length,
    pendingNotes: pending.length,
  };
}

/** Emergency exit: ragequit a note back to the main wallet. */
export async function ragequitNote(config: PoolConfig, main: HDAccount, commitment: Hex, storageKey?: Uint8Array, transport?: PoolTransport): Promise<string> {
  const session = await buildSession(config, main, storageKey, transport);
  const prepared = await session.prepareRageQuit({ commitment } as never);
  const result = await session.rageQuit(prepared as never);
  return (result as { txHash: string }).txHash;
}
