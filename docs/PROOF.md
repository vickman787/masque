# Masque proof ledger

Every sponsor claim links to code, a test, an exported report, or an
on-chain record. Entries appear here only after they are real.

| Claim | Proof | Status |
| --- | --- | --- |
| Stranger isolation, firewall, keyring | unit tests (66/66) + e2e tier1 | Done Dec 29 |
| Leak Guard fail-closed, zero direct | e2e tier3 + docs/ROUTING-REPORT.md | Done Dec 29 (VM) |
| Live Nym tunnel round-trip + exit IP | exported routing report | Pending: normal Chrome |
| Privacy Pools Sepolia keystore registration | on-chain, wallet 0x9d71…4Eb | Done Dec 29 |
| Privacy Pools Sepolia deposit → ASP → relayed withdrawal | [deposit 0.001 ETH](https://sepolia.etherscan.io/tx/0x98c452f347ce7934c0fb030fa4c01cb572d7b108073d90592b4fb7417878c886) · [keystore 1](https://sepolia.etherscan.io/tx/0x12d52128a0e6f08f5f65369af4d7eaf93ed3ea6dfbf394468501b706ce9ff886) · [keystore 2](https://sepolia.etherscan.io/tx/0xd1c60961c74f2581c9fca2cff11b991048341a8e6ba6ce8fc1f93b95cdbeb7ec) · [relayed withdrawal 0.00098 ETH to fresh stranger 0x85d3…5F00](https://sepolia.etherscan.io/tx/0x969e2a56dede78adc8a342a745736903decc4a8ffe259263f43f230672d19b21) | Done Dec 31 (SDK 1.2.0, testing deployment; ASP approved all 3 notes, withdrawal submitted by the relayer, not the main wallet) |
| Privacy Pools BNB mainnet | eth_call simulation only, block 142222148 | Done Dec 29; NO mainnet spending (decision Dec 29) |
| Ragequit + private send | [ragequit 0.001 ETH back to owner](https://sepolia.etherscan.io/tx/0xb8e91b9a50c7af20d8cf479d8e5376b95d68b038714e8cb625882f21d77ea384) · [relayed private transfer, 0.00098 ETH note for stranger 0x85d3…5F00](https://sepolia.etherscan.io/tx/0x37bd9f139ec44908d3f14b25b7efb114d0e0cb9e61bb46077b81ce526b4f2489) | Done Dec 31 (deposits 2 and 3, Dec 29) |
| TestUSDT + Arcade on BSC testnet | [TestUSDT](https://testnet.bscscan.com/address/0x42b33812E692477dee1D829CcF02B41Ce4D3F7F4) · [Arcade](https://testnet.bscscan.com/address/0x5A8343B8Ca68F2616893CB33cFb3c8D03c8f1dd6) (Sourcify verification submitted) | Done Dec 29 |
| Test dapp hosted | https://masque.verdiktlabs.site/arcade | Done Dec 29 |
| Stealth pay + announce (chain 97) | [pay](https://testnet.bscscan.com/tx/0x6e7ac71cb7a88a6d0df574ac95e3af352625912415ee77245d046ff2f6fc2cc2) · [announce](https://testnet.bscscan.com/tx/0x4f2af785567fdd0c96ae5480b3835782f911c84ffb698df139c676eed516766f) | Done Dec 29 |
| Zama shield USDCMock → cUSDCMock (chain 97) | [shield](https://testnet.bscscan.com/tx/0xba4093cdda5db356425f44830bde8e0ec78a26d0572f8ad9950cae54e1824ec0), confidential handle read back | Done Dec 29 |

## Sepolia deposits (Dec 29)
- Deposit 1 (relayed withdrawal): https://sepolia.etherscan.io/tx/0x98c452f347ce7934c0fb030fa4c01cb572d7b108073d90592b4fb7417878c886
- Deposit 2 (ragequit): https://sepolia.etherscan.io/tx/0xec9222cdbd310d553c85995fd524bf90f54589f7f4d367fd950937164101cf26
- Deposit 3 (private send): https://sepolia.etherscan.io/tx/0xe06ef3a124d4b3b0300bf9d6996723daceabd4622c1deb874ec7dca7fbeeec09
ASP approval landed Dec 31: all 3 notes ACTIVE. Flows executed Dec 31
(SDK 1.2.0, Sepolia testing deployment, no mainnet spending):
- Relayed withdrawal (deposit 1): 0.00098 ETH net to fresh stranger
  0x85d3dD88Ac1c841ba27bb43c6172E886C0ab5F00, submitted by the 0xBow
  testing relayer; gross 0.0009820038529 ETH including relayer fee,
  change note 0.0000179961471 ETH stays in the pool.
  https://sepolia.etherscan.io/tx/0x969e2a56dede78adc8a342a745736903decc4a8ffe259263f43f230672d19b21
- Ragequit (deposit 2): full 0.001 ETH back to the owner wallet.
  https://sepolia.etherscan.io/tx/0xb8e91b9a50c7af20d8cf479d8e5376b95d68b038714e8cb625882f21d77ea384
- Private send (deposit 3): relayed private transfer creating a
  0.00098 ETH note for the same stranger address inside the pool
  (note secret delivered out of band, held locally; change note
  0.000019256062129 ETH stays in the pool). Spent nullifiers confirmed
  in the receipt logs.
  https://sepolia.etherscan.io/tx/0x37bd9f139ec44908d3f14b25b7efb114d0e0cb9e61bb46077b81ce526b4f2489
Note discovery needs archive/chunked eth_getLogs (public RPC limits).

## Mainnet simulation (eth_call only, never broadcast, Dec 29)
Decision: NO mainnet spending. Sepolia + BNB testnet only.
- Block: 142222148 (BSC mainnet, chain 56)
- Entrypoint: 0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3
- PoolVault: 0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed
- Keystore: 0x6E463391c79b7e1A88eF26E0B023f9A6C9938a71
- ASP registry: 0x259C0BEa1d783c202509BD3b2688d23b8AEf58B0
- Request: prepareDeposit 0.02 BNB (value 0x470de4df820000) via SDK 1.2.0,
  depositTx.to = Entrypoint, selector 0x5dc67ea4, eth_call with balance
  state override. Result: eth_call ok.
Privacy Pools v2 has no BNB testnet deployment. The full flow is proven
on Sepolia with 0xbow's live approval service; the same code passes a
simulated deposit on BNB Chain mainnet. Everything else (strangers,
firewall, stealth, Zama, test dapp) runs on BNB testnet.
