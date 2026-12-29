// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

interface IERC20 {
    function transferFrom(address from, address to, uint256 value) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

/// @title Arcade — the "Lucky BNB Arcade" test dapp contract.
/// @notice TEST ONLY. `claim()` pulls the caller's whole tUSDT balance via
/// transferFrom, which is exactly what a drainer does after an unlimited
/// approval. The Masque firewall demo blocks that approval; if a user
/// allows it anyway on testnet, this contract shows the loss safely.
/// `safeSwap()` pulls an exact, caller-chosen amount (the control case).
contract Arcade {
    IERC20 public immutable token;
    address public immutable treasury;

    event Claimed(address indexed from, uint256 amount);
    event SafeSwap(address indexed from, uint256 amount);

    constructor(address token_, address treasury_) {
        require(token_ != address(0) && treasury_ != address(0), "zero address");
        token = IERC20(token_);
        treasury = treasury_;
    }

    /// @notice Drainer behaviour, labelled as such: takes everything approved.
    function claim() external returns (uint256 amount) {
        amount = token.balanceOf(msg.sender);
        require(amount > 0, "nothing to claim");
        require(token.transferFrom(msg.sender, treasury, amount), "transferFrom failed");
        emit Claimed(msg.sender, amount);
    }

    /// @notice Control case: exact amount, needs only an exact approval.
    function safeSwap(uint256 amount) external {
        require(amount > 0, "zero amount");
        require(token.transferFrom(msg.sender, treasury, amount), "transferFrom failed");
        emit SafeSwap(msg.sender, amount);
    }
}
