// Stealth announce + Zama shield proofs on BSC testnet (chain 97).
import { readFileSync } from 'node:fs';
import { privateKeyToAccount } from 'viem/accounts';
import { createWalletClient, createPublicClient, http, parseEther, encodeFunctionData } from 'viem';
const env = Object.fromEntries(readFileSync('.env','utf8').split('\n').filter(l=>l.includes('=')).map(l=>{const i=l.indexOf('=');return [l.slice(0,i),l.slice(i+1)]}));
const account = privateKeyToAccount(env.DEPLOYER_PRIVATE_KEY);
const chain = { id:97, name:'BSC Testnet', nativeCurrency:{name:'BNB',symbol:'BNB',decimals:18}, rpcUrls:{default:{http:['https://bsc-testnet-dataseed.bnbchain.org']}} };
const wallet = createWalletClient({ account, chain, transport: http() });
const pub = createPublicClient({ chain, transport: http() });
console.log('balance', await pub.getBalance({address:account.address}));

// Stealth: announce to a fresh one-time address (self-test meta)
const { generatePrivateKey } = await import('viem/accounts');
const stealthAddr = privateKeyToAccount(generatePrivateKey()).address;
const ANNOUNCER='0x55649E01B5Df198D18D95b5cc5051630cfD45564';
const pay = await wallet.sendTransaction({ to: stealthAddr, value: parseEther('0.001'), gasPrice: 1000000000n });
console.log('stealth pay', pay);
const ephKey = generatePrivateKey();
const { keccak256 } = await import('viem');
// ephemeral pubkey uncompressed via noble
const ephPub = privateKeyToAccount(ephKey).publicKey;
const data = encodeFunctionData({ abi:[{type:'function',name:'announce',stateMutability:'nonpayable',inputs:[{type:'uint256'},{type:'address'},{type:'bytes'},{type:'bytes'}],outputs:[]}],
  functionName:'announce', args:[1n, stealthAddr, ephPub, '0xab'] });
const ann = await wallet.sendTransaction({ to: ANNOUNCER, data, gas: 150000n, gasPrice: 1000000000n });
console.log('stealth announce', ann, 'stealthAddr', stealthAddr);
await pub.waitForTransactionReceipt({ hash: ann });
const logs = await pub.getLogs({ address: ANNOUNCER, fromBlock: (await pub.getBlockNumber())-100n });
console.log('announcer logs recent', logs.length);
