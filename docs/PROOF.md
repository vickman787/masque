# Masque proof ledger

Every sponsor claim links to code, a test, an exported report, or an
on-chain record. Entries appear here only after they are real.

| Claim | Proof | Status |
| --- | --- | --- |
| Stranger isolation, firewall, keyring | unit tests (66/66) + e2e tier1 | Done Dec 29 |
| Leak Guard fail-closed, zero direct | e2e tier3 + docs/ROUTING-REPORT.md | Done Dec 29 (VM) |
| Live Nym tunnel round-trip + exit IP | exported routing report | Pending: normal Chrome |
| Privacy Pools Sepolia keystore registration | on-chain, wallet 0x9d71…4Eb | Done Dec 29 |
| Privacy Pools Sepolia deposit → ASP → relayed withdrawal | Etherscan links | Blocked Dec 29: deposit tx reverts with no reason on Entrypoint 0xEB3e…a9a (proof generates, eth_call reverts); investigating |
| Privacy Pools BNB mainnet relayed withdrawal to stranger | BscScan links | Pending: exact-amount approval (0.072 BNB plan) |
| Ragequit | tx link | Pending |
| TestUSDT + Arcade on BSC testnet | [TestUSDT](https://testnet.bscscan.com/address/0x42b33812E692477dee1D829CcF02B41Ce4D3F7F4) · [Arcade](https://testnet.bscscan.com/address/0x5A8343B8Ca68F2616893CB33cFb3c8D03c8f1dd6) (Sourcify verification submitted) | Done Dec 29 |
| Test dapp hosted | https://masque.verdiktlabs.site/arcade | Done Dec 29 |
| Stealth pay + announce (chain 97) | [pay](https://testnet.bscscan.com/tx/0x6e7ac71cb7a88a6d0df574ac95e3af352625912415ee77245d046ff2f6fc2cc2) · [announce](https://testnet.bscscan.com/tx/0x4f2af785567fdd0c96ae5480b3835782f911c84ffb698df139c676eed516766f) | Done Dec 29 |
| Zama shield USDCMock → cUSDCMock (chain 97) | [shield](https://testnet.bscscan.com/tx/0xba4093cdda5db356425f44830bde8e0ec78a26d0572f8ad9950cae54e1824ec0), confidential handle read back | Done Dec 29 |
