// No-keys verification: re-reads Masque's live claims from public sources.
// Usage: node scripts/verify.mjs
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`); cond ? pass++ : fail++; };

async function rpc(url, method, params) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  return (await r.json()).result;
}
const BSC97 = 'https://bsc-testnet-dataseed.bnbchain.org';
const SEP = 'https://ethereum-sepolia-rpc.publicnode.com';

// Live site + install + arcade
for (const [name, url] of [['landing', 'https://masque.verdiktlabs.site/'], ['install page', 'https://masque.verdiktlabs.site/install.html'], ['privacy page', 'https://masque.verdiktlabs.site/privacy.html'], ['arcade test dapp', 'https://masque.verdiktlabs.site/arcade/']]) {
  const r = await fetch(url); ok(name + ' live', r.status === 200, url);
}
// Release zip
const rel = await fetch('https://github.com/vickman787/masque/releases/latest/download/masque-extension-v0.1.0.zip', { method: 'HEAD', redirect: 'follow' });
ok('release zip downloadable', rel.status === 200, 'v0.1.0');
// BSC testnet contracts have code
for (const [name, addr] of [['TestUSDT', '0x42b33812E692477dee1D829CcF02B41Ce4D3F7F4'], ['Arcade', '0x5A8343B8Ca68F2616893CB33cFb3c8D03c8f1dd6'], ['stealth announcer', '0x55649E01B5Df198D18D95b5cc5051630cfD45564']]) {
  const code = await rpc(BSC97, 'eth_getCode', [addr, 'latest']);
  ok(name + ' deployed (chain 97)', code && code.length > 4, addr);
}
// Proof transactions succeeded
for (const [name, url, hash] of [
  ['stealth pay', BSC97, '0x6e7ac71cb7a88a6d0df574ac95e3af352625912415ee77245d046ff2f6fc2cc2'],
  ['stealth announce', BSC97, '0x4f2af785567fdd0c96ae5480b3835782f911c84ffb698df139c676eed516766f'],
  ['Zama shield', BSC97, '0xba4093cdda5db356425f44830bde8e0ec78a26d0572f8ad9950cae54e1824ec0'],
  ['Sepolia Pools deposit 1', SEP, '0x98c452f347ce7934c0fb030fa4c01cb572d7b108073d90592b4fb7417878c886'],
  ['Sepolia Pools deposit 2', SEP, '0xec9222cdbd310d553c85995fd524bf90f54589f7f4d367fd950937164101cf26'],
  ['Sepolia Pools deposit 3', SEP, '0xe06ef3a124d4b3b0300bf9d6996723daceabd4622c1deb874ec7dca7fbeeec09'],
]) {
  const rcpt = await rpc(url, 'eth_getTransactionReceipt', [hash]);
  ok(name + ' succeeded', rcpt?.status === '0x1', hash.slice(0, 18) + '…');
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
