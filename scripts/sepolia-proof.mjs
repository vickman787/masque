// Sepolia Privacy Pools proof: register keystore, deposit 0.01 ETH,
// discover notes, relayed withdrawal to a fresh stranger if ACTIVE.
// Run: node scripts/sepolia-proof.mjs  (key from .env, testnet only)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { privateKeyToAccount } from 'viem/accounts';
import { createWalletClient, createPublicClient, http, parseEther } from 'viem';
import { sepolia } from 'viem/chains';

const env = Object.fromEntries(readFileSync('.env', 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => {
  const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1)];
}));
const account = privateKeyToAccount(env.DEPLOYER_PRIVATE_KEY);
console.log('main (testnet):', account.address);

// Reuse the extension's pool code via tsx-less dynamic import of built
// sources is not possible; replicate the session build with the SDK.
const sdk = await import('@0xbow/privacy-pools-v2-sdk');
const { keccak256, toBytes } = await import('viem');
const APP = 'TODO-privacy-pools-v2';
const payload = {
  domain: { name: 'Standardized Secret Derivation', version: '1', chainId: 11155111,
    verifyingContract: '0x0000000000000000000000000000000000000000',
    salt: keccak256(toBytes(APP)) },
  types: { SecretDerivation: [{ name: 'purpose', type: 'string' }, { name: 'addressHash', type: 'bytes32' }] },
  primaryType: 'SecretDerivation',
  message: {
    purpose: 'This signature is used to deterministically derive application-specific secrets from your master seed. It is not a transaction and will not cost any gas.',
    addressHash: keccak256(toBytes(account.address)),
  },
};
const signature = await account.signTypedData(payload);
const keys = new sdk.CryptoService().deriveKeysFromSignature({
  signature, signerAddress: account.address,
  addressHash: payload.message.addressHash, revocableKeyIndex: '0x0',
});
const protocolKeys = { ...keys, revocableKeyIndex: '0x0' };

const relayerUrl = 'https://relayer-v2-staging-149184580131.us-east1.run.app';
const details = await (await fetch(`${relayerUrl}/v1/details/evm/11155111`)).json();
console.log('relayer details keys:', Object.keys(details));

const walletClient = createWalletClient({ account, chain: sepolia, transport: http('https://ethereum-sepolia-rpc.publicnode.com') });
const deployment = {
  poolAddress: '0x09b94d3127019298757A6ceeB7911922085f7C01',
  entrypointAddress: '0xEB3e3961008952348445513e418ad6F43C23ca9a',
  keystoreAddress: '0x6d264aCb9C3A7A3105c29470AfE2F5F1EC203C73',
  aspRegistryAddress: '0x35D29EFDCf067599ab4A53cf40229477f0b1cA9c',
  relaySwapsAddress: '0x0000000000000000000000000000000000000000',
};
const relayerInfo = sdk.relayerInfoFromDetails({ url: relayerUrl, name: '0xBow Relayer (staging)', status: 'active' }, details);
console.log('relayerInfo:', relayerInfo);

const builder = sdk.PoolSessionBuilder.fromConfig({
  chainId: 11155111, rpcUrl: 'https://ethereum-sepolia-rpc.publicnode.com',
  ownerAddress: account.address, protocolKeys,
  aspUrl: 'https://api-dev.0xbow.io', relayers: [relayerInfo],
  walletInteractor: { type: 'viem', walletClient },
  circuitGatewayUrls: ['https://gateway.pinata.cloud/ipfs', 'https://ipfs.filebase.io/ipfs', ...sdk.DEFAULT_IPFS_GATEWAY_URLS],
  circuitManifest: Object.fromEntries(Object.entries(sdk.DEFAULT_CIRCUIT_MANIFEST).map(([n, e]) => [n,
    Object.fromEntries(Object.entries(e).map(([k, v]) => [k, k.endsWith('Sha256') && !v.startsWith('0x') ? `0x${v}` : v]))])),
});
const session = await builder.create();
const state = existsSync('docs/sepolia-proof.json') ? JSON.parse(readFileSync('docs/sepolia-proof.json', 'utf8')) : {};

if (!(await session.isKeystoreRegistered())) {
  console.log('registering keystore...');
  const reg = await session.registerKeystore();
  console.log('registerKeystore:', reg);
  state.register = reg?.txHash ?? String(reg);
}
if (!state.deposit) {
  console.log('depositing 0.1 ETH...');
  const prepared = await session.prepareDeposit({
    tokenId: '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
    value: `0x${parseEther('0.1').toString(16)}`,
  });
  console.log('prepared keys:', Object.keys(prepared), JSON.stringify(prepared).slice(0,400));
  console.log('depositTx:', JSON.stringify(prepared.depositTx).slice(0, 300));
  const pc = createPublicClient({ chain: sepolia, transport: http('https://ethereum-sepolia-rpc.publicnode.com') });
  try {
    await pc.call({ account: account.address, to: prepared.depositTx.to, data: prepared.depositTx.data, value: BigInt(prepared.depositTx.value ?? '0x16345785d8a0000') });
    console.log('eth_call ok');
  } catch (e) { console.log('eth_call revert:', e.message.slice(0, 600)); }
  const dep = await session.executeDeposit(prepared);
  console.log('deposit:', dep);
  state.deposit = dep?.txHash ?? dep?.hash ?? String(dep);
  writeFileSync('docs/sepolia-proof.json', JSON.stringify(state, null, 2));
}
await session.discoverNotes();
const exported = await session.exportAccount();
console.log('notes:', JSON.stringify(exported).slice(0, 600));
state.notes = exported;
writeFileSync('docs/sepolia-proof.json', JSON.stringify(state, null, 2));
console.log('state saved', state.deposit);
