// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title Arc Characters
/// @notice Wallet-owned voxel character storage for Blue Story on Arc testnet, readable by any browser.
/// @dev The blob uses a game-defined format for a name, look settings, and a 16x16 pixel face texture.
///      This contract does not parse or validate its content; only its byte length is checked.
///      All data is public onchain: players must not put private data in it. Clearing or replacing
///      a blob does not erase historical transaction data. Saving costs gas only, with no payment.
///      There is no owner, administrator, token, fund-handling functionality, or upgrade mechanism.
contract ArcCharacters {
    /// @notice Maximum permitted character blob length in bytes.
    uint256 public constant MAX_SIZE = 1024;

    /// @dev Latest blob per wallet; private visibility does not make onchain data confidential.
    mapping(address => bytes) private characters;

    /// @notice The supplied character blob is empty.
    error EmptyData();

    /// @notice The supplied character blob exceeds MAX_SIZE bytes.
    /// @param size Supplied blob length in bytes.
    error DataTooLarge(uint256 size);

    /// @notice The calling wallet has no character to clear.
    error NothingSaved();

    /// @notice A wallet saved or replaced its character blob.
    /// @param player Wallet whose character was saved.
    /// @param size Saved blob length in bytes.
    event CharacterSaved(address indexed player, uint256 size);

    /// @notice A wallet cleared its current character blob.
    /// @param player Wallet whose character was cleared.
    event CharacterCleared(address indexed player);

    /// @notice Save your character, replacing any previously saved blob; costs gas only.
    /// @dev Reverts with EmptyData for zero bytes or DataTooLarge for more than MAX_SIZE bytes.
    ///      Content is not parsed or validated and is public onchain. Do not include private data.
    /// @param data Character blob encoded in the game's format.
    function save(bytes calldata data) external {
        uint256 size = data.length;
        if (size == 0) revert EmptyData();
        if (size > MAX_SIZE) revert DataTooLarge(size);

        characters[msg.sender] = data;
        emit CharacterSaved(msg.sender, size);
    }

    /// @notice Delete your currently stored character blob.
    /// @dev Reverts with NothingSaved when no blob is stored. Historical data remains public.
    function clear() external {
        if (characters[msg.sender].length == 0) revert NothingSaved();

        delete characters[msg.sender];
        emit CharacterCleared(msg.sender);
    }

    /// @notice Read a wallet's current character blob.
    /// @param player Wallet to query.
    /// @return The saved game-defined bytes, or empty bytes when nothing is saved.
    function get(address player) external view returns (bytes memory) {
        return characters[player];
    }

    /// @notice Check whether a wallet currently has a saved character.
    /// @param player Wallet to query.
    /// @return True if a nonempty character blob is stored.
    function hasCharacter(address player) external view returns (bool) {
        return characters[player].length != 0;
    }
}
