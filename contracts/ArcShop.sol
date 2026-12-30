// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @title Arc Shop
/// @notice TEST USDC item shop for the Blue Story browser game on Arc testnet.
/// @dev Every purchase payment transfers directly from the buyer to the BlueStory
///      reward pool in the same transaction; purchase funds never pass through this shop.
///      The pool is simply BlueStory's balance of the configured six-decimal USDC token.
///      Consumable counts are cumulative purchases, not remaining inventory: the game
///      tracks their use in the browser. Gun counts are permanent, wallet-specific unlocks.
///      There is no owner, administrator, withdrawal mechanism, or upgrade mechanism.
///      Unsolicited tokens sent directly to this shop cannot be recovered.
contract ArcShop is ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice Number of items; valid identifiers run from 0 through 7.
    uint8 public constant ITEM_COUNT = 8;
    /// @notice Maximum consumable quantity per purchase; guns require exactly one.
    uint32 public constant MAX_QTY = 20;

    /// @notice Six-decimal TEST USDC payment token, fixed at construction.
    IERC20 public immutable usdc;
    /// @notice Existing BlueStory reward pool receiving every purchase payment.
    address public immutable pool;

    /// @notice Cumulative purchases per wallet and item; gun counts are always zero or one.
    /// @dev Consumable usage is tracked in the browser and never decrements these counts.
    mapping(address => mapping(uint8 => uint32)) public bought;

    /// @notice A constructor address was zero.
    error ZeroAddress();
    /// @notice The item identifier is outside the catalog.
    error InvalidItem();
    /// @notice Quantity is zero, exceeds MAX_QTY, or is not one for a gun.
    error InvalidQuantity();
    /// @notice The buyer already owns this gun unlock.
    /// @param item Identifier of the already unlocked gun.
    error AlreadyUnlocked(uint8 item);

    /// @notice A purchase was recorded and its full payment sent directly to the pool.
    /// @param player Wallet purchasing the items.
    /// @param item Catalog item identifier.
    /// @param qty Number of units purchased.
    /// @param cost Total payment in six-decimal USDC units.
    event Purchased(address indexed player, uint8 indexed item, uint32 qty, uint256 cost);

    /// @param usdc_ Six-decimal TEST USDC token used by the existing BlueStory pool.
    /// @param pool_ Existing BlueStory contract address; its USDC balance is the reward pool.
    constructor(address usdc_, address pool_) {
        if (usdc_ == address(0) || pool_ == address(0)) revert ZeroAddress();
        usdc = IERC20(usdc_);
        pool = pool_;
    }

    /// @notice Buy consumables or permanently unlock a gun. Approve this shop first.
    /// @dev Records purchases before transferring directly from the buyer to the pool.
    ///      A failed transfer reverts the entire purchase, including its recorded count.
    ///      Consumable additions use checked uint32 arithmetic and revert on overflow.
    /// @param item Item identifier, from 0 through 7.
    /// @param qty Units to buy: 1 through MAX_QTY for consumables, exactly 1 for guns.
    function buy(uint8 item, uint32 qty) external nonReentrant {
        if (item >= ITEM_COUNT) revert InvalidItem();
        if (qty == 0 || qty > MAX_QTY) revert InvalidQuantity();
        if (item >= 6) {
            if (qty != 1) revert InvalidQuantity();
            if (bought[msg.sender][item] != 0) revert AlreadyUnlocked(item);
        }

        uint256 cost = priceOf(item) * qty;
        bought[msg.sender][item] += qty;
        usdc.safeTransferFrom(msg.sender, pool, cost);
        emit Purchased(msg.sender, item, qty, cost);
    }

    /// @notice Return the fixed unit price for an item in six-decimal USDC units.
    /// @param item Item identifier, from 0 through 7; other identifiers revert InvalidItem.
    /// @return Unit price in the token's smallest units.
    function priceOf(uint8 item) public pure returns (uint256) {
        if (item >= ITEM_COUNT) revert InvalidItem();
        if (item == 0) return 20_000;  // Health Pack
        if (item == 1) return 10_000;  // Ammo Pack
        if (item == 2) return 30_000;  // Big Ammo Pack
        if (item == 3) return 50_000;  // Shield
        if (item == 4) return 50_000;  // Damage Boost
        if (item == 5) return 30_000;  // Speed Boost
        if (item == 6) return 100_000; // Double Shot gun (one-time unlock)
        return 100_000;               // Fast Gun (item 7, one-time unlock)
    }

    /// @notice Return cumulative purchases of a valid item, not its remaining inventory.
    /// @param player Wallet to query.
    /// @param item Item identifier, from 0 through 7; other identifiers revert InvalidItem.
    /// @return Cumulative units purchased, or zero or one for a gun unlock.
    function boughtBy(address player, uint8 item) external view returns (uint32) {
        if (item >= ITEM_COUNT) revert InvalidItem();
        return bought[player][item];
    }

    /// @notice Return cumulative purchase counts in item-id order, not remaining inventory.
    /// @param player Wallet to query.
    /// @return counts Eight entries; gun entries at indices 6 and 7 are zero or one.
    function balances(address player) external view returns (uint32[8] memory counts) {
        for (uint8 item; item < ITEM_COUNT; ++item) {
            counts[item] = bought[player][item];
        }
    }

    /// @notice Return all fixed unit prices in item-id order, in six-decimal USDC units.
    /// @return amounts Eight entries, one price for each item identifier.
    function prices() external pure returns (uint256[8] memory amounts) {
        for (uint8 item; item < ITEM_COUNT; ++item) {
            amounts[item] = priceOf(item);
        }
    }
}
