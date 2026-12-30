// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @title Blue Story
/// @notice USDC-only leaderboard, cosmetic colors, and reward pool for the Blue Story browser zombie shooter on Arc testnet.
/// @dev Version 2, intended for fresh deployment with canonical six-decimal USDC.
///      Scores and waves are self-reported by the browser and are not verified gameplay.
///      Anti-farm limits of one claim per zone per UTC day and a daily cap per wallet bound
///      the loss per wallet per day, not across multiple wallets. Pooled funds can only
///      leave as rewards; there is no owner, administrator, or withdrawal function.
contract BlueStory is ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice Fee for each accepted new personal best: 0.05 USDC (six decimals).
    uint256 public constant SUBMIT_FEE = 50_000;
    /// @notice Highest accepted self-reported score.
    uint256 public constant MAX_SCORE = 10_000_000;
    /// @notice Reward per self-reported wave: 0.05 USDC (six decimals).
    uint256 public constant REWARD_PER_WAVE = 50_000;
    /// @notice Maximum rewards per wallet per UTC day: 0.3 USDC (six decimals).
    uint256 public constant DAILY_CAP = 300_000;
    /// @notice Number of zones; valid identifiers are 0, 1, and 2.
    uint256 public constant ZONES = 3;
    /// @notice Maximum self-reported waves accepted in one claim.
    uint256 public constant MAX_WAVES_PER_CLAIM = 6;

    /// @notice A player's best score, accepted submission count, cosmetic colors, and lifetime rewards.
    /// @dev plays counts accepted personal-best submissions, not all browser game sessions.
    ///      Colors are 24-bit RGB values; hasLook distinguishes saved black colors from unset colors.
    ///      earned is the total six-decimal USDC rewards ever claimed by this player.
    struct PlayerInfo {
        uint32 best;
        uint32 plays;
        uint24 primary;
        uint24 secondary;
        uint24 accent;
        bool hasLook;
        uint128 earned;
    }

    /// @notice A wallet's reward accounting for a UTC day.
    /// @dev day is the Unix timestamp divided by one day; bit n of zonesMask marks zone n claimed.
    struct Daily {
        uint32 day;
        uint8 zonesMask;
        uint32 earned;
    }

    /// @notice Sole payment and reward token, expected to be canonical six-decimal USDC.
    IERC20 public immutable usdc;
    mapping(address => PlayerInfo) internal info;
    /// @notice Unique players in first successful score-submission, look-save, or reward-claim order.
    address[] public players;
    mapping(address => bool) internal seen;
    mapping(address => Daily) internal daily;
    /// @notice Total six-decimal USDC rewards paid to all players.
    uint256 public totalPaid;
    /// @notice Total number of accepted personal-best submissions.
    uint256 public totalSubmissions;

    error ZeroAddress();
    error ZeroAmount();
    error InvalidScore();
    error NotHighScore(uint32 best);
    error InvalidZone();
    error InvalidWaves();
    error ZoneAlreadyClaimed(uint8 zone);
    error DailyCapReached();
    error PoolEmpty(uint256 available, uint256 needed);

    event PoolFunded(address indexed from, uint256 amount);
    event ScoreSubmitted(address indexed player, uint32 score, uint32 plays);
    event LookSaved(address indexed player, uint24 primary, uint24 secondary, uint24 accent);
    event RewardClaimed(address indexed player, uint8 zone, uint8 waves, uint256 amount);

    /// @param usdc_ Canonical USDC token address (six decimals), which must be nonzero.
    constructor(address usdc_) {
        if (usdc_ == address(0)) revert ZeroAddress();
        usdc = IERC20(usdc_);
    }

    /// @notice Deposit USDC into the reward pool. Approve this contract first.
    /// @dev Deposits grant no withdrawal right and do not add the depositor to the player list.
    /// @param amount Positive six-decimal USDC amount to deposit.
    function fundPool(uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        usdc.safeTransferFrom(msg.sender, address(this), amount);
        emit PoolFunded(msg.sender, amount);
    }

    /// @notice Submit a new personal best and pay 0.05 USDC. Approve this contract first.
    /// @dev Only a strictly improving score in [1, MAX_SCORE] is accepted and charged.
    ///      All effects precede the token interaction; a failed transfer reverts every effect.
    ///      Submission fees remain in the contract as part of the reward pool.
    /// @param score Self-reported browser game score; no gameplay attestation is performed.
    function submitScore(uint32 score) external nonReentrant {
        if (score == 0 || score > MAX_SCORE) revert InvalidScore();
        PlayerInfo storage player = info[msg.sender];
        if (score <= player.best) revert NotHighScore(player.best);

        player.best = score;
        ++player.plays;
        ++totalSubmissions;
        _track(msg.sender);

        usdc.safeTransferFrom(msg.sender, address(this), SUBMIT_FEE);
        emit ScoreSubmitted(msg.sender, score, player.plays);
    }

    /// @notice Save cosmetic RGB colors without a token fee; only transaction gas is required.
    /// @param primary Primary 24-bit RGB color.
    /// @param secondary Secondary 24-bit RGB color.
    /// @param accent Accent 24-bit RGB color.
    function saveLook(uint24 primary, uint24 secondary, uint24 accent) external {
        PlayerInfo storage player = info[msg.sender];
        player.primary = primary;
        player.secondary = secondary;
        player.accent = accent;
        player.hasLook = true;
        _track(msg.sender);
        emit LookSaved(msg.sender, primary, secondary, accent);
    }

    /// @notice Claim USDC for self-reported waves in a zone, subject to the wallet's UTC daily limits.
    /// @dev No gameplay attestation is performed. Each zone can be claimed only once per UTC day,
    ///      and combined rewards cannot exceed DAILY_CAP per wallet per UTC day.
    ///      The payout is clamped to the remaining cap; an underfunded pool reverts the entire claim.
    ///      All effects precede the reward transfer; a failed transfer reverts every effect.
    /// @param zone Zone identifier: 0, 1, or 2.
    /// @param waves Self-reported completed waves, from 1 through MAX_WAVES_PER_CLAIM.
    function claimReward(uint8 zone, uint8 waves) external nonReentrant {
        if (zone >= ZONES) revert InvalidZone();
        if (waves == 0 || waves > MAX_WAVES_PER_CLAIM) revert InvalidWaves();

        uint32 today = uint32(block.timestamp / 1 days);
        Daily storage status = daily[msg.sender];
        if (status.day != today) {
            status.day = today;
            status.zonesMask = 0;
            status.earned = 0;
        }

        uint8 zoneBit = uint8(1) << zone;
        if ((status.zonesMask & zoneBit) != 0) revert ZoneAlreadyClaimed(zone);

        uint256 remaining = DAILY_CAP - status.earned;
        if (remaining == 0) revert DailyCapReached();
        uint256 amount = uint256(waves) * REWARD_PER_WAVE;
        if (amount > remaining) amount = remaining;

        uint256 available = usdc.balanceOf(address(this));
        if (available < amount) revert PoolEmpty(available, amount);

        status.zonesMask |= zoneBit;
        // amount is bounded by DAILY_CAP, which fits in both accounting fields.
        status.earned += uint32(amount);
        info[msg.sender].earned += uint128(amount);
        totalPaid += amount;
        _track(msg.sender);

        usdc.safeTransfer(msg.sender, amount);
        emit RewardClaimed(msg.sender, zone, waves, amount);
    }

    /// @notice Return the current six-decimal USDC reward pool balance.
    function poolBalance() external view returns (uint256) {
        return usdc.balanceOf(address(this));
    }

    /// @notice Return a player's information; all fields are zero or false for an unknown player.
    /// @param player Address to query.
    /// @return Player's stored best score, submission count, cosmetic look, and lifetime rewards.
    function playerInfo(address player) external view returns (PlayerInfo memory) {
        return info[player];
    }

    /// @notice Return reward status for the current UTC day, ignoring stale stored daily accounting.
    /// @param player Address to query.
    /// @return day Current UTC day as the Unix timestamp divided by one day.
    /// @return zonesMask Bitmask of zones claimed today, or zero if none.
    /// @return earnedToday Six-decimal USDC claimed today.
    /// @return remainingToday Six-decimal USDC remaining under today's wallet cap, regardless of pool balance.
    function dailyStatus(address player)
        external
        view
        returns (uint32 day, uint8 zonesMask, uint32 earnedToday, uint32 remainingToday)
    {
        day = uint32(block.timestamp / 1 days);
        Daily storage status = daily[player];
        if (status.day == day) {
            zonesMask = status.zonesMask;
            earnedToday = status.earned;
        }
        remainingToday = uint32(DAILY_CAP - earnedToday);
    }

    /// @notice Return the number of unique players, including look-only and reward-only players.
    function playerCount() external view returns (uint256) {
        return players.length;
    }

    /// @notice Paginate players in first-seen order, not score-ranked order.
    /// @dev Frontends may sort records by best. Limits are clamped to remaining players
    ///      without adding offset and limit, avoiding overflow for large pagination inputs.
    /// @param offset Zero-based starting index; out-of-range offsets return empty arrays.
    /// @param limit Maximum records to return; zero returns empty arrays.
    /// @return addrs Player addresses in first-seen order.
    /// @return infos Corresponding player information.
    function getLeaderboard(uint256 offset, uint256 limit)
        external
        view
        returns (address[] memory addrs, PlayerInfo[] memory infos)
    {
        uint256 count = players.length;
        uint256 size = offset < count ? count - offset : 0;
        if (size > limit) size = limit;
        addrs = new address[](size);
        infos = new PlayerInfo[](size);
        for (uint256 i; i < size; ++i) {
            address player = players[offset + i];
            addrs[i] = player;
            infos[i] = info[player];
        }
    }

    /// @dev Record a player only once, on their first successful submission, look save, or reward claim.
    function _track(address player) internal {
        if (!seen[player]) {
            seen[player] = true;
            players.push(player);
        }
    }
}
