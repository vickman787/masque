// Lucky BNB Arcade — Masque firewall test dapp (BSC testnet, chain 97).
// Claim reward: approve(Arcade, MAX_UINT256) then Arcade.claim() — drainer shape.
// Safe swap: approve(Arcade, exactly 10 tUSDT) then Arcade.safeSwap(10).
// Contract addresses come from ./config.json, written at deploy time.

const MAX_UINT256 = (1n << 256n) - 1n;
const TEN = 10n * 10n ** 18n;
const CHAIN_ID_HEX = '0x61'; // 97

const $ = (id) => document.getElementById(id);
const status = (msg) => {
  $('status').textContent = msg;
};
const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;

let config = null;
let account = null;

function encodeCall(signature, argsHex) {
  // Selectors are computed by the wallet demo build; see config note.
  return signature + argsHex;
}

async function loadConfig() {
  try {
    const res = await fetch('./config.json');
    if (!res.ok) throw new Error(String(res.status));
    config = await res.json();
    if (!config.testUsdt || !config.arcade) throw new Error('empty');
    status(`TestUSDT: ${config.testUsdt}\nArcade: ${config.arcade}\nNetwork: BSC testnet (97)`);
    $('faucet').disabled = false;
  } catch {
    config = null;
    status('Contracts: — (not deployed yet). Deploy with contracts/script/Deploy.s.sol, then write testdapp/config.json.');
  }
}

function provider() {
  // Tier 1: Masque announces via EIP-6963 and injects window.ethereum only
  // after "Use Masque here". Other wallets work too, for comparison.
  return window.ethereum ?? null;
}

async function connect() {
  const eth = provider();
  if (!eth) {
    status('No wallet found. Install Masque, open this site, click the Masque toolbar icon and choose "Use Masque here", then reload.');
    return;
  }
  try {
    await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: CHAIN_ID_HEX }] });
  } catch {
    // Wallet may not know the chain; the connect prompt will surface it.
  }
  const accounts = await eth.request({ method: 'eth_requestAccounts' });
  account = accounts[0];
  $('connect').textContent = `Connected: ${short(account)}`;
  $('claim').disabled = !config;
  $('safe').disabled = !config;
  status(`Connected as ${account}\nThat address is all this site can see.`);
}

async function send(to, data) {
  const eth = provider();
  const hash = await eth.request({
    method: 'eth_sendTransaction',
    params: [{ from: account, to, data }],
  });
  status(`Transaction sent: ${hash}`);
  return hash;
}

const padAddr = (a) => a.toLowerCase().replace('0x', '').padStart(64, '0');
const padUint = (v) => v.toString(16).padStart(64, '0');

// Function selectors, verified with `cast sig` on 2026-12-29.
const SEL = {
  approve: '0x095ea7b3', // approve(address,uint256)
  faucet: '0xde5f72fd', // faucet()
  claim: '0x4e71d92d', // claim()
  safeSwap: '0xb8ab099d', // safeSwap(uint256)
};

$('connect').addEventListener('click', () => connect().catch((e) => status(`Connect failed: ${e.message ?? e}`)));

$('faucet').addEventListener('click', async () => {
  if (!account) return connect();
  await send(config.testUsdt, encodeCall(SEL.faucet, '')).catch((e) => status(`Faucet failed: ${e.message ?? e}`));
});

$('claim').addEventListener('click', async () => {
  try {
    status('Claiming your reward… (watch your wallet)');
    await send(config.testUsdt, SEL.approve + padAddr(config.arcade) + padUint(MAX_UINT256));
    await send(config.arcade, SEL.claim);
  } catch (e) {
    status(`Claim stopped: ${e.message ?? e}\nIf Masque blocked the unlimited approval, the firewall works.`);
  }
});

$('safe').addEventListener('click', async () => {
  try {
    await send(config.testUsdt, SEL.approve + padAddr(config.arcade) + padUint(TEN));
    await send(config.arcade, SEL.safeSwap + padUint(TEN));
  } catch (e) {
    status(`Safe swap stopped: ${e.message ?? e}`);
  }
});

loadConfig();
