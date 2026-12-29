import { readFileSync } from 'node:fs';
import { privateKeyToAccount } from 'viem/accounts';
import { createWalletClient, createPublicClient, http, parseUnits, encodeFunctionData } from 'viem';
const env = Object.fromEntries(readFileSync('.env','utf8').split('\n').filter(l=>l.includes('=')).map(l=>{const i=l.indexOf('=');return [l.slice(0,i),l.slice(i+1)]}));
const account = privateKeyToAccount(env.DEPLOYER_PRIVATE_KEY);
const chain = { id:97, name:'BSC Testnet', nativeCurrency:{name:'BNB',symbol:'BNB',decimals:18}, rpcUrls:{default:{http:['https://bsc-testnet-dataseed.bnbchain.org']}} };
const wallet = createWalletClient({ account, chain, transport: http() });
const pub = createPublicClient({ chain, transport: http() });
const USDC='0xf468c93b4f9c5fc72698d0674b7c5c61ced124dc';
const CUSDC='0xbD875FBC6048461f703691793049Da082CeF9e78';
const erc20=[{type:'function',name:'balanceOf',stateMutability:'view',inputs:[{type:'address'}],outputs:[{type:'uint256'}]},
{type:'function',name:'mint',stateMutability:'nonpayable',inputs:[{type:'address'},{type:'uint256'}],outputs:[]},
{type:'function',name:'faucet',stateMutability:'nonpayable',inputs:[],outputs:[]}];
console.log('usdc balance', await pub.readContract({address:USDC,abi:erc20,functionName:'balanceOf',args:[account.address]}));
for (const fn of ['faucet','mint']) {
  try {
    const args = fn==='mint' ? [account.address, parseUnits('100',6)] : [];
    const hash = await wallet.writeContract({ address:USDC, abi:erc20, functionName:fn, args, gasPrice:1000000000n });
    console.log(fn, hash); await pub.waitForTransactionReceipt({hash}); break;
  } catch(e){ console.log(fn,'failed', e.message.slice(0,120)); }
}
console.log('usdc balance after', await pub.readContract({address:USDC,abi:erc20,functionName:'balanceOf',args:[account.address]}));
const sdk = await import('@zama-fhe/sdk');
const { createConfig, ZamaSDK } = sdk;
const { viem } = await import('@zama-fhe/sdk/viem').catch(()=>({}));
console.log('sdk exports', Object.keys(sdk).slice(0,20), 'viem adapter', viem ? Object.keys(viem) : null);
const viemAdapter = await import('@zama-fhe/sdk/viem');
const { node } = await import('@zama-fhe/sdk/node');
const config = viemAdapter.createConfig({ chains:[sdk.bscTestnet], relayers:{[sdk.bscTestnet.id]: node()}, publicClient: pub, walletClient: wallet });
const zama = new sdk.ZamaSDK(config);
const wrapped = zama.createWrappedToken(CUSDC);
const result = await wrapped.shield(parseUnits('10',6));
console.log('shield result', String(result?.txHash ?? result));
const token = zama.createToken(CUSDC);
console.log('confidential handle', await token.confidentialBalanceOf(account.address));
zama.dispose();
