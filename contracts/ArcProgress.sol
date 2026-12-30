// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title Arc Progress
/// @notice Wallet-specific Blue Night Hub and ARC CINEMA unlock records for Blue Story on Arc testnet.
/// @dev Exists only so a wallet keeps its unlock in any browser. The browser game reports
///      the Wave 1 clear; gameplay is not verified onchain, and anyone can unlock their wallet.
///      Calling unlockHub costs gas only: there is no payment, token, owner, administrator,
///      fund-handling functionality, or upgrade mechanism.
contract ArcProgress {
    /// @notice Unlock block timestamp in Unix seconds per wallet; zero means locked.
    mapping(address => uint64) public unlockedAt;

    /// @notice The calling wallet already has its unlock recorded.
    error AlreadyUnlocked();

    /// @notice A wallet unlocked both the Blue Night Hub and ARC CINEMA.
    /// @param player Wallet whose unlock was recorded.
    /// @param at Unlock block timestamp in Unix seconds.
    event HubUnlocked(address indexed player, uint64 at);

    /// @notice Record your Blue Night Hub and ARC CINEMA unlock after a browser-reported Wave 1 clear.
    /// @dev The Wave 1 clear is not verified onchain. Costs gas only and reverts with
    ///      AlreadyUnlocked if the calling wallet already has a nonzero unlock timestamp.
    function unlockHub() external {
        if (unlockedAt[msg.sender] != 0) revert AlreadyUnlocked();

        uint64 at = uint64(block.timestamp);
        unlockedAt[msg.sender] = at;
        emit HubUnlocked(msg.sender, at);
    }

    /// @notice Check whether a wallet has unlocked the Blue Night Hub and ARC CINEMA.
    /// @param player Wallet to query.
    /// @return True when the wallet's recorded unlock timestamp is nonzero.
    function isHubUnlocked(address player) external view returns (bool) {
        return unlockedAt[player] != 0;
    }
}
