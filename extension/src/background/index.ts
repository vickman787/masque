// Background service worker: keyring, stranger registry, firewall router.
// The seed lives only here, in memory, while unlocked. Pages and dapps
// never see it. Every dapp request is assessed by the firewall first.
import { formatEther, parseEther, type Address, type Hex } from 'viem';
import { assessRequest, type Assessment } from '../lib/firewall';
import {
  createMnemonic,
  decryptVaultWithKey,
  decryptVaultWithPassword,
  deriveMain,
  deriveStranger,
  encryptVaultWithKey,
  encryptVaultWithPassword,
  isValidMnemonic,
  seedBytes,
  type Vault,
} from '../lib/keyring';
import { StrangerRegistry, type Stranger } from '../lib/strangers';
import { CHAINS, rpc, type Transport } from '../lib/chains';
import { RouteLog, decideRoute, type TunnelState } from '../lib/routing';
import { classifySender, providerOrigin } from '../lib/senderGuard';
import { guardGlobalWebSocket } from '../lib/wsGuard';

interface Approval {
  origin: string;
  strangerIndex: number;
  token: Address;
  spender: Address;
  amount: string;
  txHash: string;
  at: number;
}

interface StoredState {
  vault: Vault | null;
  registryCipher: Vault | null;
  chainId: number;
  blockedCount: number;
  approvals: Approval[];
  passkeyCredentialId: string | null;
  mixnetEnabled: boolean;
}

interface PendingRequest {
  id: string;
  kind: 'connect' | 'sign';
  origin: string;
  method: string;
  params: unknown;
  assessment: Assessment | null;
  stranger: Stranger | null;
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
}

let mnemonic: string | null = null;
let registry = new StrangerRegistry();
let state: StoredState = { vault: null, registryCipher: null, chainId: 97, blockedCount: 0, approvals: [], passkeyCredentialId: null, mixnetEnabled: true };
const pending = new Map<string, PendingRequest>();
let loaded = false;

async function load(): Promise<void> {
  if (loaded) return;
  const stored = await chrome.storage.local.get('masque');
  if (stored.masque) state = { ...state, ...(stored.masque as StoredState) };
  loaded = true;
}

async function save(): Promise<void> {
  if (mnemonic) {
    state.registryCipher = await encryptVaultWithKey(registry.serialize(), new TextEncoder().encode(mnemonic));
  }
  await chrome.storage.local.set({ masque: state });
}

const routeLog = new RouteLog();
// FIX 5: no legitimate direct WebSocket outside the offscreen tunnel
// host; block and log every attempt.
guardGlobalWebSocket((host) => routeLog.record({ host, route: 'blocked', latencyMs: 0, ok: false, kind: 'websocket' }));
let tunnelState: TunnelState = 'down';
let tunnelError = '';

async function ensureOffscreen(): Promise<void> {
  const contexts = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT' as never] });
  if (contexts.length > 0) return;
  await chrome.offscreen.createDocument({
    url: 'src/offscreen/index.html',
    reasons: ['WORKERS' as never],
    justification: 'Hosts the Nym mixnet tunnel (WASM + worker) for private network requests',
  });
}

async function refreshTunnelState(): Promise<TunnelState> {
  try {
    await ensureOffscreen();
    const res = await chrome.runtime.sendMessage({ type: 'masque:mix:status' });
    tunnelState = (res?.state as TunnelState) ?? 'down';
    tunnelError = String(res?.lastError ?? '');
  } catch {
    tunnelState = 'down';
  }
  return tunnelState;
}

/** Leak Guard transport: mixnet or blocked, direct only if user disabled mixnet. */
const routedTransport = async (url: string, init: { method: string; headers: Record<string, string>; body?: string | undefined; binary?: boolean | undefined }, kind = 'rpc') => {
  const host = new URL(url).host;
  const started = Date.now();
  if (state.mixnetEnabled) await refreshTunnelState();
  const route = decideRoute({ mixnetEnabled: state.mixnetEnabled, tunnelState });
  if (route === 'blocked') {
    routeLog.record({ host, route, latencyMs: 0, ok: false, kind });
    throw new Error('Mixnet tunnel is not up. Request blocked by Leak Guard (no direct fallback).');
  }
  if (route === 'direct') {
    const res = await fetch(url, { method: init.method, headers: init.headers, ...(init.body ? { body: init.body } : {}) });
    routeLog.record({ host, route, latencyMs: Date.now() - started, ok: res.ok, kind });
    if (init.binary) {
      const buf = new Uint8Array(await res.arrayBuffer());
      let bin = '';
      for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      return { status: res.status, text: btoa(bin) };
    }
    return { status: res.status, text: await res.text() };
  }
  const res = await chrome.runtime.sendMessage({ type: 'masque:mix:fetch', url, ...init });
  routeLog.record({ host, route, latencyMs: res?.latencyMs ?? Date.now() - started, ok: !!res?.ok, kind });
  if (!res?.ok) throw new Error(res?.error ?? 'mixFetch failed');
  return { status: res.status, text: res.text };
};

function routedRpc(chainId: number, method: string, params: unknown[] = []): Promise<unknown> {
  return rpc(chainId, method, params, routedTransport as Transport);
}

async function unlockWith(phrase: string): Promise<void> {
  mnemonic = phrase;
  if (state.registryCipher) {
    try {
      registry = StrangerRegistry.deserialize(await decryptVaultWithKey(state.registryCipher, new TextEncoder().encode(phrase)));
    } catch {
      registry = new StrangerRegistry();
    }
  }
}

function publicState() {
  return {
    hasWallet: !!state.vault,
    unlocked: !!mnemonic,
    mainAddress: mnemonic ? deriveMain(mnemonic).address : null,
    chainId: state.chainId,
    strangers: registry.list().map((s) => ({ ...s, connected: registry.isConnected(s.origin) })),
    blockedCount: state.blockedCount,
    approvals: state.approvals,
    passkey: !!state.passkeyCredentialId,
    mixnetEnabled: state.mixnetEnabled,
    tunnelState,
    tunnelError,
    routeSummary: routeLog.summary(),
  };
}

async function balanceOf(address: Address): Promise<string> {
  const wei = (await routedRpc(state.chainId, 'eth_getBalance', [address, 'latest'])) as string;
  return formatEther(BigInt(wei));
}

function openPrompt(id: string): void {
  void chrome.windows.create({
    url: chrome.runtime.getURL(`src/popup/index.html?request=${id}`),
    type: 'popup',
    width: 380,
    height: 640,
  });
}

function promptUser(req: Omit<PendingRequest, 'resolve' | 'reject'>): Promise<unknown> {
  return new Promise((resolve, reject) => {
    pending.set(req.id, { ...req, resolve, reject });
    openPrompt(req.id);
  });
}

const READ_METHODS = new Set([
  'eth_blockNumber', 'eth_getBalance', 'eth_call', 'eth_estimateGas',
  'eth_gasPrice', 'eth_getTransactionCount', 'eth_getTransactionReceipt', 'eth_getCode',
  'eth_getBlockByNumber',
]);

async function signAndSend(stranger: Stranger, tx: Record<string, unknown>): Promise<string> {
  if (!mnemonic) throw new Error('Wallet locked');
  const account = deriveStranger(mnemonic, stranger.index);
  const nonce = parseInt((await routedRpc(state.chainId, 'eth_getTransactionCount', [account.address, 'pending'])) as string, 16);
  const gasPrice = BigInt((await routedRpc(state.chainId, 'eth_gasPrice')) as string);
  let gas = 100_000n;
  try {
    gas = BigInt((await routedRpc(state.chainId, 'eth_estimateGas', [{ from: account.address, to: tx.to, data: tx.data, value: tx.value }])) as string);
  } catch {
    // Estimate can revert (e.g. drainer claim without approval); cap and let
    // the chain decide. The firewall already gated the request.
  }
  const signed = await account.signTransaction({
    chainId: state.chainId,
    to: tx.to as Address,
    data: (tx.data as Hex | undefined) ?? '0x',
    value: tx.value ? BigInt(tx.value as string) : 0n,
    nonce,
    gas,
    gasPrice,
    type: 'legacy',
  });
  return (await routedRpc(state.chainId, 'eth_sendRawTransaction', [signed])) as string;
}

async function handleProviderRequest(origin: string, method: string, params: unknown): Promise<unknown> {
  await load();
  if (method === 'eth_accounts') return registry.accountsFor(origin);
  if (method === 'eth_chainId') return '0x' + state.chainId.toString(16);
  if (method === 'net_version') return String(state.chainId);
  if (READ_METHODS.has(method)) return routedRpc(state.chainId, method, Array.isArray(params) ? params : []);

  if (!mnemonic) {
    openPrompt('unlock');
    throw new Error('Masque is locked. Unlock it, then try again.');
  }

  if (method === 'eth_requestAccounts') {
    const existing = registry.get(origin);
    if (existing && registry.isConnected(origin)) return [existing.address];
    const index = existing?.index ?? registry.nextIndex();
    const address = existing?.address ?? deriveStranger(mnemonic, index).address;
    const stranger: Stranger = existing ?? {
      origin, index, address, createdAt: Date.now(), fundedVia: 'none', maxLossUsd: null, connectedAt: null,
    };
    const approved = await promptUser({
      id: crypto.randomUUID(), kind: 'connect', origin, method, params, assessment: null, stranger,
    });
    if (!approved) throw new Error('User rejected the connection');
    if (!existing) registry.create(origin, address);
    registry.connect(origin);
    await save();
    return registry.accountsFor(origin);
  }

  const stranger = registry.get(origin);
  if (!stranger || !registry.isConnected(origin)) throw new Error('Not connected. Call eth_requestAccounts first.');

  const assessment = assessRequest({ method, params }, {
    origin, strangerAddress: stranger.address, strangerIndex: stranger.index, chainId: state.chainId,
  });

  // FIX 3: real eth_simulateV1 preview through the routed transport.
  if (method === 'eth_sendTransaction') {
    try {
      const { parseSimulation, assessSimulation, simulateParams } = await import('../lib/simulate');
      const tx = ((params as Record<string, unknown>[])[0] ?? {}) as { to?: string; data?: string; value?: string };
      const result = await routedRpc(state.chainId, 'eth_simulateV1', simulateParams(stranger.address, tx));
      const sim = parseSimulation(result as never, stranger.address);
      const verdict = assessSimulation(sim, { to: String(tx.to ?? ''), strangerTokenBalances: {} });
      assessment.reasons.push(
        sim.ok
          ? `Simulated: ${sim.tokenOut.length} token transfer(s) out, ${sim.tokenIn.length} in`
          : 'Simulation failed: this call would revert',
        ...verdict.reasons,
      );
      if (verdict.highRisk && assessment.verdict === 'review') {
        assessment.verdict = 'block';
        assessment.title = 'High risk: simulation shows a drain';
      }
    } catch {
      assessment.reasons.push('Decoded, not simulated (simulation unavailable)');
    }
  }

  if (assessment.verdict === 'allow') {
    if (method === 'wallet_switchEthereumChain') {
      state.chainId = parseInt(String((params as { chainId: string }[])[0]?.chainId), 16);
      await save();
    }
    return null;
  }

  const decision = (await promptUser({
    id: crypto.randomUUID(), kind: 'sign', origin, method, params, assessment, stranger,
  })) as { action: 'confirm' | 'exact' | 'reject' } | null;

  if (!decision || decision.action === 'reject') {
    if (assessment.verdict === 'block') {
      state.blockedCount += 1;
      await save();
    }
    throw new Error('User rejected the request');
  }

  const account = deriveStranger(mnemonic, stranger.index);
  if (method === 'eth_sendTransaction') {
    let tx = { ...((params as Record<string, unknown>[])[0]) };
    if (decision.action === 'exact' && assessment.exactRewrite && assessment.decoded?.spender) {
      const { encodeFunctionData, erc20Abi } = await import('viem');
      tx = {
        ...tx,
        data: encodeFunctionData({
          abi: erc20Abi, functionName: 'approve',
          args: [assessment.decoded.spender, BigInt(assessment.exactRewrite.amount)],
        }),
      };
    }
    const hash = await signAndSend(stranger, tx);
    if (assessment.decoded?.functionName === 'approve' && assessment.decoded.spender && assessment.decoded.token) {
      state.approvals.push({
        origin, strangerIndex: stranger.index, token: assessment.decoded.token,
        spender: assessment.decoded.spender,
        amount: decision.action === 'exact' ? assessment.exactRewrite!.amount : (assessment.decoded.amount ?? '0'),
        txHash: hash, at: Date.now(),
      });
      await save();
    }
    return hash;
  }
  if (method === 'personal_sign') {
    const raw = String((params as unknown[])[0]);
    return account.signMessage({ message: raw.startsWith('0x') ? { raw: raw as Hex } : raw });
  }
  if (method === 'eth_signTypedData_v4' || method === 'eth_signTypedData_v3') {
    const parsed = JSON.parse(String((params as unknown[])[1]));
    return account.signTypedData({
      domain: parsed.domain, types: parsed.types, primaryType: parsed.primaryType, message: parsed.message,
    });
  }
  throw new Error(`Unsupported method ${method}`);
}

// Injected provider + bridge. Self-contained: serialized into the page,
// so they must not close over anything in this module.
function providerFunc(): void {
  const w = window as unknown as Record<string, unknown>;
  if (w.__masqueInjected) return;
  w.__masqueInjected = true;
  let seq = 0;
  const waiting = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  window.addEventListener('message', (ev) => {
      if (ev.source !== window || ev.origin !== window.location.origin) return;
    const d = ev.data as { __masque?: string; id?: number; result?: unknown; error?: string };
    if (d?.__masque !== 'response' || d.id === undefined) return;
    const entry = waiting.get(d.id);
    if (!entry) return;
    waiting.delete(d.id);
    if (d.error) entry.reject(new Error(d.error));
    else entry.resolve(d.result);
  });
  const provider = {
    isMasque: true,
    request: ({ method, params }: { method: string; params?: unknown }) =>
      new Promise((resolve, reject) => {
        const id = ++seq;
        waiting.set(id, { resolve, reject });
        window.postMessage({ __masque: 'request', id, method, params }, '*');
      }),
    on: () => undefined,
    removeListener: () => undefined,
  };
  w.ethereum = provider;
  const info = { uuid: 'masque-6963-0000-0000-000000000001', name: 'Masque', icon: '', rdns: 'site.verdiktlabs.masque' };
  const announce = () =>
    window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: Object.freeze({ info, provider }) }));
  window.addEventListener('eip6963:requestProvider', announce);
  announce();
}

function bridgeFunc(): void {
  const w = window as unknown as Record<string, unknown>;
  if (w.__masqueBridge) return;
  w.__masqueBridge = true;
  window.addEventListener('message', (ev) => {
    // FIX 2: only the top page itself may talk to the bridge. A
    // cross-origin iframe must not learn the stranger or raise prompts.
    if (ev.source !== window || ev.origin !== window.location.origin) return;
    const d = ev.data as { __masque?: string; id?: number; method?: string; params?: unknown };
    if (d?.__masque !== 'request' || d.id === undefined) return;
    chrome.runtime.sendMessage(
      { type: 'masque:provider', origin: window.location.origin, method: d.method, params: d.params },
      (resp: { result?: unknown; error?: string }) => {
        window.postMessage(
          { __masque: 'response', id: d.id, result: resp?.result, error: resp?.error ?? chrome.runtime.lastError?.message },
          window.location.origin,
        );
      },
    );
  });
}

async function enableOnTab(tabId: number): Promise<void> {
  await chrome.scripting.executeScript({ target: { tabId }, world: 'ISOLATED', func: bridgeFunc });
  await chrome.scripting.executeScript({ target: { tabId }, world: 'MAIN', func: providerFunc });
}

async function handlePopupMessage(msg: Record<string, unknown>): Promise<unknown> {
  await load();
  switch (msg.type) {
    case 'masque:ping':
      return { ok: true, version: chrome.runtime.getManifest().version };
    case 'masque:state':
      return publicState();
    case 'masque:create':
      return { phrase: createMnemonic() };
    case 'masque:saveWallet': {
      const phrase = String(msg.phrase);
      if (!isValidMnemonic(phrase)) throw new Error('Invalid recovery phrase');
      if (msg.password) state.vault = await encryptVaultWithPassword(phrase, String(msg.password));
      else if (msg.prfKey) state.vault = await encryptVaultWithKey(phrase, new Uint8Array(msg.prfKey as number[]));
      else throw new Error('Choose a password or passkey');
      if (msg.credentialId) state.passkeyCredentialId = String(msg.credentialId);
      await unlockWith(phrase);
      await save();
      return publicState();
    }
    case 'masque:unlock': {
      if (!state.vault) throw new Error('No wallet yet');
      const phrase = msg.password
        ? await decryptVaultWithPassword(state.vault, String(msg.password))
        : await decryptVaultWithKey(state.vault, new Uint8Array(msg.prfKey as number[]));
      await unlockWith(phrase);
      return publicState();
    }
    case 'masque:lock':
      mnemonic = null;
      return publicState();
    case 'masque:balances': {
      if (!mnemonic) throw new Error('Locked');
      const main = deriveMain(mnemonic).address;
      const out: Record<string, string> = { [main]: await balanceOf(main) };
      for (const s of registry.list()) out[s.address] = await balanceOf(s.address);
      return out;
    }
    case 'masque:sendPublic': {
      if (!mnemonic) throw new Error('Locked');
      const account = deriveMain(mnemonic);
      const nonce = parseInt((await routedRpc(state.chainId, 'eth_getTransactionCount', [account.address, 'pending'])) as string, 16);
      const gasPrice = BigInt((await routedRpc(state.chainId, 'eth_gasPrice')) as string);
      const signed = await account.signTransaction({
        chainId: state.chainId, to: msg.to as Address, value: parseEther(String(msg.amountBnb)),
        nonce, gas: 21_000n, gasPrice, type: 'legacy',
      });
      const hash = await routedRpc(state.chainId, 'eth_sendRawTransaction', [signed]);
      return { hash, explorer: `${CHAINS[state.chainId]?.explorer}/tx/${hash}` };
    }
    case 'masque:stealthMeta': {
      if (!mnemonic) throw new Error('Locked');
      const { deriveStealthKeys, encodeMetaAddress } = await import('../lib/stealth');
      return { metaAddress: encodeMetaAddress(deriveStealthKeys(mnemonic)) };
    }
    case 'masque:sendStealth': {
      if (!mnemonic) throw new Error('Locked');
      const stealth = await import('../lib/stealth');
      const meta = stealth.parseMetaAddress(String(msg.metaAddress));
      const { stealthAddress, ephemeralPub, viewTag } = stealth.generateStealthAddress(meta);
      const account = deriveMain(mnemonic);
      let nonce = parseInt((await routedRpc(state.chainId, 'eth_getTransactionCount', [account.address, 'pending'])) as string, 16);
      const gasPrice = BigInt((await routedRpc(state.chainId, 'eth_gasPrice')) as string);
      const pay = await account.signTransaction({
        chainId: state.chainId, to: stealthAddress, value: parseEther(String(msg.amountBnb)),
        nonce: nonce++, gas: 21_000n, gasPrice, type: 'legacy',
      });
      const payHash = await routedRpc(state.chainId, 'eth_sendRawTransaction', [pay]);
      const announce = await account.signTransaction({
        chainId: state.chainId, to: stealth.ANNOUNCER,
        data: stealth.announceCalldata(stealthAddress, ephemeralPub, viewTag),
        nonce, gas: 120_000n, gasPrice, type: 'legacy',
      });
      const announceHash = await routedRpc(state.chainId, 'eth_sendRawTransaction', [announce]);
      return { stealthAddress, payHash, announceHash, explorer: `${CHAINS[state.chainId]?.explorer}/tx/${payHash}` };
    }
    case 'masque:scanStealth': {
      if (!mnemonic) throw new Error('Locked');
      const stealth = await import('../lib/stealth');
      const keys = stealth.deriveStealthKeys(mnemonic);
      const head = parseInt((await routedRpc(state.chainId, 'eth_blockNumber')) as string, 16);
      const from = Math.max(0, head - Number(msg.blocks ?? 5000));
      const logs = (await routedRpc(state.chainId, 'eth_getLogs', [{
        address: stealth.ANNOUNCER,
        topics: ['0x5f0eab8057630ba7676c49b4f21a0231414e79474595be8e4c432fbf6bf0f4e7'],
        fromBlock: `0x${from.toString(16)}`, toBlock: 'latest',
      }])) as { topics: string[]; data: string; transactionHash: string }[];
      const found: { stealthAddress: string; txHash: string }[] = [];
      for (const log of logs) {
        // data: ephemeralPubKey bytes + metadata bytes (ABI dynamic pair)
        const data = log.data.slice(2);
        const ephOff = parseInt(data.slice(0, 64), 16) * 2;
        const ephLen = parseInt(data.slice(ephOff, ephOff + 64), 16);
        const ephHex = data.slice(ephOff + 64, ephOff + 64 + ephLen * 2);
        const metaOff = parseInt(data.slice(64, 128), 16) * 2;
        const viewTag = parseInt(data.slice(metaOff + 64, metaOff + 66), 16);
        const ephemeralPub = new Uint8Array(ephHex.match(/../g)?.map((b) => parseInt(b, 16)) ?? []);
        const hit = stealth.checkAnnouncement(keys, ephemeralPub, viewTag);
        if (hit) found.push({ stealthAddress: hit.stealthAddress, txHash: log.transactionHash });
      }
      return { scanned: logs.length, fromBlock: from, toBlock: head, found };
    }
    case 'masque:zamaShield': {
      if (!mnemonic) throw new Error('Locked');
      const { shieldToVault } = await import('../lib/zama');
      return shieldToVault(deriveMain(mnemonic), String(msg.amount), (url, init) => routedTransport(url, init, 'zama'));
    }
    case 'masque:zamaBalance': {
      if (!mnemonic) throw new Error('Locked');
      const { vaultBalance } = await import('../lib/zama');
      return vaultBalance(deriveMain(mnemonic), (url, init) => routedTransport(url, init, 'zama'));
    }
    case 'masque:enableHere': {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) throw new Error('No active tab');
      await enableOnTab(tab.id);
      return { ok: true, url: tab.url };
    }
    case 'masque:enableTab':
      await enableOnTab(Number(msg.tabId));
      return { ok: true };
    case 'masque:disconnect':
      registry.disconnect(String(msg.origin));
      await save();
      return publicState();
    case 'masque:revoke': {
      const approval = state.approvals[Number(msg.index)];
      if (!approval || !mnemonic) throw new Error('Approval not found');
      const stranger = registry.list().find((s) => s.index === approval.strangerIndex);
      if (!stranger) throw new Error('Stranger not found');
      const { encodeFunctionData, erc20Abi } = await import('viem');
      const hash = await signAndSend(stranger, {
        to: approval.token,
        data: encodeFunctionData({ abi: erc20Abi, functionName: 'approve', args: [approval.spender, 0n] }),
      });
      state.approvals.splice(Number(msg.index), 1);
      await save();
      return { hash, state: publicState() };
    }
    case 'masque:fundPrivate': {
      if (!mnemonic) throw new Error('Locked');
      const { BNB_POOL, SEPOLIA_POOL, fundStranger } = await import('../lib/pools');
      const config = msg.network === 'bnb' ? BNB_POOL : SEPOLIA_POOL;
      if (config.chainId === 56 && msg.confirmMainnet !== true) {
        throw new Error('Mainnet funding needs explicit exact-amount confirmation');
      }
      const recipient = String(msg.recipient) as Address;
      const amountWei = parseEther(String(msg.amount));
      const result = await fundStranger(config, deriveMain(mnemonic), recipient, amountWei, seedBytes(mnemonic), (url, init) => routedTransport(url, init, 'pools'));
      const stranger = registry.list().find((x) => x.address === recipient);
      if (stranger && result.stage === 'ready') {
        stranger.fundedVia = 'private';
        await save();
      }
      return result;
    }
    case 'masque:setMixnet': {
      state.mixnetEnabled = msg.enabled === true;
      await save();
      if (state.mixnetEnabled) {
        await ensureOffscreen();
        void chrome.runtime.sendMessage({ type: 'masque:mix:start' }).catch(() => undefined);
      }
      return publicState();
    }
    case 'masque:mixStatus': {
      await refreshTunnelState();
      return { tunnelState, tunnelError, mixnetEnabled: state.mixnetEnabled, routeSummary: routeLog.summary(), entries: routeLog.list().slice(-50) };
    }
    case 'masque:ipCheck': {
      // Exit IP as seen through the tunnel; direct IP is never fetched here.
      const res = await routedTransport('https://api.ipify.org?format=json', { method: 'GET', headers: {}, body: '' });
      return JSON.parse(res.text) as { ip: string };
    }
    case 'masque:setChain':
      if (!CHAINS[Number(msg.chainId)]) throw new Error('Unsupported chain');
      state.chainId = Number(msg.chainId);
      await save();
      return publicState();
    case 'masque:pending': {
      const req = pending.get(String(msg.id));
      if (!req) return null;
      return { id: req.id, kind: req.kind, origin: req.origin, method: req.method, params: req.params, assessment: req.assessment, stranger: req.stranger };
    }
    case 'masque:decide': {
      const req = pending.get(String(msg.id));
      if (!req) throw new Error('Request expired');
      pending.delete(req.id);
      req.resolve(msg.decision);
      return { ok: true };
    }
    default:
      throw new Error(`Unknown message ${String(msg.type)}`);
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const run = async () => {
    try {
      const cls = classifySender(sender, chrome.runtime.id, String(msg?.type));
      if (cls === 'reject') throw new Error('Rejected: untrusted sender');
      if (cls === 'provider') {
        // Origin from the sender, never from the message body (FIX 1).
        return { result: await handleProviderRequest(providerOrigin(sender), String(msg.method), msg.params) };
      }
      return await handlePopupMessage(msg as Record<string, unknown>);
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
  };
  void run().then(sendResponse);
  return true;
});

chrome.runtime.onInstalled.addListener(() => {
  void load();
});
