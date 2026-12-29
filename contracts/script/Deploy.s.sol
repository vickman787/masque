// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {TestUSDT} from "../src/TestUSDT.sol";
import {Arcade} from "../src/Arcade.sol";

interface Vm {
    function envUint(string calldata name) external returns (uint256);
    function startBroadcast(uint256 privateKey) external;
    function stopBroadcast() external;
    function addr(uint256 privateKey) external returns (address);
}

/// Deploy to BSC testnet (chain 97):
///   forge script script/Deploy.s.sol --root contracts --rpc-url bsc_testnet --broadcast --verify
/// Requires DEPLOYER_PRIVATE_KEY (testnet only), BSC_TESTNET_RPC_URL, BSCSCAN_API_KEY in .env.
contract Deploy {
    Vm internal constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    function run() external returns (TestUSDT token, Arcade arcade) {
        uint256 pk = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address deployer = vm.addr(pk);
        vm.startBroadcast(pk);
        token = new TestUSDT();
        arcade = new Arcade(address(token), deployer);
        vm.stopBroadcast();
    }
}
