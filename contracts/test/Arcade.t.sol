// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {TestUSDT} from "../src/TestUSDT.sol";
import {Arcade} from "../src/Arcade.sol";

/// Minimal cheatcode interface so tests need no forge-std checkout.
interface Vm {
    function prank(address msgSender) external;
    function expectRevert() external;
    function warp(uint256 newTimestamp) external;
}

contract ArcadeTest {
    Vm internal constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    TestUSDT internal token;
    Arcade internal arcade;
    address internal treasury = address(0x7EA5);
    address internal user = address(0xB0B);

    function setUp() public {
        token = new TestUSDT();
        arcade = new Arcade(address(token), treasury);
        vm.prank(user);
        token.faucet();
    }

    function testFaucetMints() public view {
        require(token.balanceOf(user) == 1_000 ether, "faucet amount");
    }

    function testFaucetCooldown() public {
        vm.prank(user);
        vm.expectRevert();
        token.faucet();
    }

    function testClaimDrainsAfterUnlimitedApproval() public {
        vm.prank(user);
        token.approve(address(arcade), type(uint256).max);
        vm.prank(user);
        uint256 taken = arcade.claim();
        require(taken == 1_000 ether, "claim amount");
        require(token.balanceOf(user) == 0, "user drained");
        require(token.balanceOf(treasury) == 1_000 ether, "treasury got it");
    }

    function testClaimFailsWithoutApproval() public {
        vm.prank(user);
        vm.expectRevert();
        arcade.claim();
    }

    function testSafeSwapExactApproval() public {
        vm.prank(user);
        token.approve(address(arcade), 10 ether);
        vm.prank(user);
        arcade.safeSwap(10 ether);
        require(token.balanceOf(user) == 990 ether, "only exact amount left");
        require(token.allowance(user, address(arcade)) == 0, "allowance spent");
    }

    function testSafeSwapCannotExceedApproval() public {
        vm.prank(user);
        token.approve(address(arcade), 10 ether);
        vm.prank(user);
        vm.expectRevert();
        arcade.safeSwap(11 ether);
    }
}
