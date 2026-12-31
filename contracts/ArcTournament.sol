// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @title Arc Tournament
/// @notice Weekly Blue Story tournaments on Arc testnet using six-decimal TEST USDC only.
/// @dev The immutable game server key is the only trusted party: it attests gameplay scores
///      and the weekly offchain top 10. Onchain checks bound points per submission and per
///      UTC day, but do not prove gameplay. The offchain top 10 is checked onchain only for
///      ordering, membership (joined with positive score), and uniqueness; omitted players
///      are not checked. There is no owner, admin, withdrawal, key rotation, or upgrade.
///      Configure the constructor with the correct six-decimal TEST USDC token. Only entry
///      fees and accounting rollovers fund weekly pools. Direct token donations are not
///      credited and cannot be recovered. Only claims transfer tokens out of this contract.
contract ArcTournament is EIP712, ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice Entry fee in six-decimal TEST USDC units: 0.10 USDC.
    uint256 public constant ENTRY_FEE = 100_000;
    /// @notice Monday, January 5, 1970 at 00:00 UTC.
    uint256 public constant WEEK_OFFSET = 4 days;
    /// @notice Claim period measured from the exclusive end of the prize week, not finalization.
    uint256 public constant CLAIM_WINDOW = 21 days;
    /// @notice Maximum scores in one atomic batch.
    uint256 public constant MAX_BATCH = 20;

    /// @notice Exact EIP-712 score type hash; nonces are global across players and weeks.
    bytes32 public constant SCORE_TYPEHASH = keccak256(
        "Score(address player,uint32 week,uint8 kind,uint8 id,uint16 points,uint32 day,uint256 nonce,uint64 expires)"
    );
    /// @notice Exact EIP-712 result type hash.
    bytes32 public constant RESULT_TYPEHASH = keccak256("Result(uint32 week,bytes32 winnersHash)");

    /// @notice Server-attested gameplay award. Days are Unix day numbers; kinds are 1 through 5.
    struct Score {
        address player;
        uint32 week;
        uint8 kind;
        uint8 id;
        uint16 points;
        uint32 day;
        uint256 nonce;
        uint64 expires;
    }

    /// @notice Weekly result payload; winnersHash is keccak256(abi.encodePacked(winners)).
    struct Result {
        uint32 week;
        bytes32 winnersHash;
    }

    /// @notice Fixed six-decimal TEST USDC token.
    IERC20 public immutable usdc;
    /// @notice Fixed ECDSA game server signer, with no rotation mechanism.
    address public immutable signer;

    mapping(uint32 => mapping(address => bool)) private joined;
    mapping(uint32 => address[]) private players;
    mapping(uint32 => uint256) private pool;
    mapping(uint32 => mapping(address => uint256)) private score;
    mapping(uint32 => mapping(address => uint256)) private lastAt;
    mapping(uint256 => bool) private usedNonce;

    /// @notice Accepted wave points per wallet per UTC day, capped at 4000.
    mapping(address => mapping(uint32 => uint256)) public wavePoints;
    mapping(address => mapping(uint32 => uint8)) private questMask;
    mapping(address => uint256) private streak;
    mapping(address => uint32) private lastFullDay;
    /// @notice Accepted raid damage points per wallet per UTC day, capped at 900.
    mapping(address => mapping(uint32 => uint256)) public raidDamagePoints;
    /// @notice Whether the wallet received its single raid rank bonus on this UTC day.
    mapping(address => mapping(uint32 => bool)) public rankBonusClaimed;
    /// @notice Accepted minigame points by wallet, UTC day, and game (0 or 1), capped at 20.
    mapping(address => mapping(uint32 => mapping(uint8 => uint256))) public minigamePoints;
    /// @notice Combined accepted minigame points per wallet per UTC day, capped at 40.
    mapping(address => mapping(uint32 => uint256)) public minigameDailyPoints;

    mapping(uint32 => address[]) private weekWinners;
    /// @notice One-based finalized rank; zero means not a listed winner.
    mapping(uint32 => mapping(address => uint256)) public rankOf;
    /// @notice Whether the week's signed result has been accepted.
    mapping(uint32 => bool) public finalized;
    /// @notice Timestamp when a week's result was accepted.
    mapping(uint32 => uint256) public finalizedAt;
    /// @notice Whether a listed winner has claimed this week's prize.
    mapping(uint32 => mapping(address => bool)) public claimed;
    /// @notice Total TEST USDC units paid for a week.
    mapping(uint32 => uint256) public paid;
    /// @notice Whether expired leftovers have already been credited to a later week.
    mapping(uint32 => bool) public rolled;
    /// @notice The week's pool when its result was accepted; prizes are shares of this amount.
    mapping(uint32 => uint256) public prizeBase;

    error ZeroAddress();
    error AlreadyJoined();
    error NotJoined();
    error InvalidWeek();
    error SignatureExpired();
    error NonceAlreadyUsed();
    error InvalidSignature();
    error LengthMismatch();
    error BatchTooLarge();
    error InvalidKind();
    error InvalidId();
    error InvalidPoints();
    error InvalidDay();
    error NotRaidDay();
    error DailyCapExceeded();
    error QuestAlreadyDone();
    error RankBonusAlreadyClaimed();
    error WeekNotEnded();
    error AlreadyFinalized();
    error InvalidWinnerCount();
    error DuplicateWinner();
    error WinnerHasNoScore();
    error InvalidOrdering();
    error NotFinalized();
    error NotWinner();
    error AlreadyClaimed();
    error ClaimWindowClosed();
    error ClaimWindowOpen();
    error AlreadyRolled();

    /// @notice An entry fee was received and the player joined the week.
    event Joined(uint32 indexed week, address indexed player);
    /// @notice An accepted submission added points; points includes any automatic quest bonuses.
    /// @dev A quest completing the set emits one award of 60, or 160 with the streak bonus.
    event ScoreAdded(
        uint32 indexed week,
        address indexed player,
        uint8 kind,
        uint8 id,
        uint16 points,
        uint256 total
    );
    /// @notice The server's ordered winner list was accepted for an ended week.
    event Finalized(uint32 indexed week, address[] winners);
    /// @notice A winner received a prize in six-decimal TEST USDC units.
    event Claimed(uint32 indexed week, address indexed player, uint256 amount);
    /// @notice Expired leftovers were credited internally to the current week; no token transfer.
    event Rolled(uint32 indexed week, uint32 indexed toWeek, uint256 amount);
    /// @notice Prize shares with no winner, and rounding dust, were credited internally to the current week at finalization.
    event Carried(uint32 indexed week, uint32 indexed toWeek, uint256 amount);

    /// @param usdc_ Six-decimal TEST USDC contract on Arc testnet.
    /// @param signer_ ECDSA address of the game server key that attests scores and results.
    constructor(address usdc_, address signer_) EIP712("ArcTournament", "1") {
        if (usdc_ == address(0) || signer_ == address(0)) revert ZeroAddress();
        usdc = IERC20(usdc_);
        signer = signer_;
    }

    /// @notice Current Monday-based week, returning zero before the first Monday offset.
    function currentWeek() public view returns (uint32) {
        if (block.timestamp < WEEK_OFFSET) return 0;
        uint256 week = (block.timestamp - WEEK_OFFSET) / 7 days;
        if (week > type(uint32).max) revert InvalidWeek();
        return uint32(week);
    }

    /// @notice Inclusive Monday 00:00 UTC start timestamp of a week.
    function weekStart(uint32 week) public pure returns (uint256) {
        return WEEK_OFFSET + uint256(week) * 7 days;
    }

    /// @notice Exclusive end timestamp: the following Monday 00:00 UTC.
    function weekEnd(uint32 week) public pure returns (uint256) {
        return WEEK_OFFSET + (uint256(week) + 1) * 7 days;
    }

    /// @notice Current UTC Unix day number.
    function today() public view returns (uint256) {
        return block.timestamp / 1 days;
    }

    /// @notice True on Saturday or Sunday, using Monday = 0 weekday numbering.
    function isRaidDay(uint256 day) public pure returns (bool) {
        return (day % 7 + 3) % 7 >= 5;
    }

    /// @notice Join the current week for 0.10 TEST USDC; approve this contract first.
    function join() external nonReentrant {
        uint32 week = currentWeek();
        if (joined[week][msg.sender]) revert AlreadyJoined();
        usdc.safeTransferFrom(msg.sender, address(this), ENTRY_FEE);
        joined[week][msg.sender] = true;
        players[week].push(msg.sender);
        pool[week] += ENTRY_FEE;
        emit Joined(week, msg.sender);
    }

    /// @notice Relay one signed score for any joined player; the relayer pays gas only.
    function submit(Score calldata s, bytes calldata sig) external nonReentrant {
        _submit(s, sig);
    }

    /// @notice Relay at most 20 scores atomically; any invalid entry reverts the whole batch.
    /// @dev Empty equal-length arrays are a no-op. Order matters for quest and streak updates.
    function submitMany(Score[] calldata list, bytes[] calldata sigs) external nonReentrant {
        uint256 count = list.length;
        if (count != sigs.length) revert LengthMismatch();
        if (count > MAX_BATCH) revert BatchTooLarge();
        for (uint256 i; i < count; ++i) {
            _submit(list[i], sigs[i]);
        }
    }

    /// @notice Accept the server's top 1 to 10 for an ended week, once; anyone may relay.
    /// @dev Hash the ordered address[] with keccak256(abi.encodePacked(winners)). Ties use
    ///      ascending last-score timestamps; equal timestamps may appear in either order.
    ///      This checks only listed winners, not whether better unlisted players exist.
    ///      Late finalization does not extend the claim window or reverse a rollover.
    function finalize(uint32 week, address[] calldata winners, bytes calldata sig) external nonReentrant {
        if (week >= currentWeek()) revert WeekNotEnded();
        if (finalized[week]) revert AlreadyFinalized();
        // a week whose pool was already credited forward can no longer be finalized (it would credit the same funds twice)
        if (rolled[week]) revert AlreadyRolled();
        uint256 count = winners.length;
        if (count == 0 || count > 10) revert InvalidWinnerCount();
        bytes32 resultHash = keccak256(abi.encode(RESULT_TYPEHASH, week, keccak256(abi.encodePacked(winners))));
        _requireSignature(resultHash, sig);

        for (uint256 i; i < count; ++i) {
            address winner = winners[i];
            if (!joined[week][winner]) revert NotJoined();
            if (score[week][winner] == 0) revert WinnerHasNoScore();
            if (rankOf[week][winner] != 0) revert DuplicateWinner();
            if (i != 0) {
                address previous = winners[i - 1];
                uint256 previousScore = score[week][previous];
                uint256 winnerScore = score[week][winner];
                if (winnerScore > previousScore) revert InvalidOrdering();
                if (winnerScore == previousScore && lastAt[week][winner] < lastAt[week][previous]) {
                    revert InvalidOrdering();
                }
            }
            weekWinners[week].push(winner);
            rankOf[week][winner] = i + 1;
        }
        finalized[week] = true;
        finalizedAt[week] = block.timestamp;
        // Shares of ranks that nobody holds, and rounding dust, go straight to the open week's pool.
        uint256 base = pool[week];
        uint256 allocated;
        for (uint256 r = 1; r <= count; ++r) {
            allocated += _prize(base, r);
        }
        prizeBase[week] = base;
        pool[week] = allocated;
        uint256 unfilled = base - allocated;
        if (unfilled != 0) {
            uint32 destination = currentWeek();
            pool[destination] += unfilled;
            emit Carried(week, destination, unfilled);
        }
        emit Finalized(week, winners);
    }

    /// @notice Prize for a one-based rank: a share of the pool at finalization (or the current pool before it).
    /// @dev Rank 1: 40%; 2: 25%; 3: 15%; 4 to 10: equal shares of 20%. Each rounds down.
    ///      Invalid ranks return zero. Unfilled shares and rounding dust remain for rollover.
    function prizeFor(uint32 week, uint256 rank) public view returns (uint256) {
        return _prize(finalized[week] ? prizeBase[week] : pool[week], rank);
    }

    function _prize(uint256 amount, uint256 rank) private pure returns (uint256) {
        if (rank == 1) return amount * 4000 / 10000;
        if (rank == 2) return amount * 2500 / 10000;
        if (rank == 3) return amount * 1500 / 10000;
        if (rank >= 4 && rank <= 10) return amount * 2000 / (10000 * 7);
        return 0;
    }

    /// @notice Claim your finalized prize through the inclusive claim deadline.
    /// @dev Records the claim and paid amount before transferring only to the winning caller.
    function claim(uint32 week) external nonReentrant {
        if (!finalized[week]) revert NotFinalized();
        uint256 rank = rankOf[week][msg.sender];
        if (rank == 0) revert NotWinner();
        if (claimed[week][msg.sender]) revert AlreadyClaimed();
        if (block.timestamp > weekEnd(week) + CLAIM_WINDOW) revert ClaimWindowClosed();
        uint256 amount = prizeFor(week, rank);
        claimed[week][msg.sender] = true;
        paid[week] += amount;
        usdc.safeTransfer(msg.sender, amount);
        emit Claimed(week, msg.sender, amount);
    }

    /// @notice Credit expired leftovers to the current week, once; anyone may call.
    /// @dev Works even if a week was never finalized. No token transfer occurs. The source
    ///      pool remains a historical prize basis; rolled prevents counting it twice.
    function rollover(uint32 week) external nonReentrant {
        if (block.timestamp <= weekEnd(week) + CLAIM_WINDOW) revert ClaimWindowOpen();
        if (rolled[week]) revert AlreadyRolled();
        uint256 leftover = pool[week] - paid[week];
        uint32 destination = currentWeek();
        pool[destination] += leftover;
        rolled[week] = true;
        emit Rolled(week, destination, leftover);
    }

    /// @notice Accounted weekly pool, including rollovers and without subtracting paid claims.
    function poolOf(uint32 week) external view returns (uint256) {
        return pool[week];
    }

    /// @notice Number of joined players in a week.
    function playerCount(uint32 week) external view returns (uint256) {
        return players[week].length;
    }

    /// @notice Player at a zero-based entry-order index; out-of-range indices revert.
    function playerAt(uint32 week, uint256 i) external view returns (address) {
        return players[week][i];
    }

    /// @notice Entry-order pagination, not ranking; out-of-range offsets return an empty array.
    function playersPage(uint32 week, uint256 offset, uint256 limit) external view returns (address[] memory page) {
        uint256 count = players[week].length;
        uint256 size = offset < count ? count - offset : 0;
        if (size > limit) size = limit;
        page = new address[](size);
        for (uint256 i; i < size; ++i) {
            page[i] = players[week][offset + i];
        }
    }

    /// @notice Whether a player paid to join a week.
    function isJoined(uint32 week, address player) external view returns (bool) {
        return joined[week][player];
    }

    /// @notice Total tournament points, including quest completion and streak bonuses.
    function scoreOf(uint32 week, address player) external view returns (uint256) {
        return score[week][player];
    }

    /// @notice Timestamp of the player's most recently accepted award in this week.
    function lastScoreAt(uint32 week, address player) external view returns (uint256) {
        return lastAt[week][player];
    }

    /// @notice Completed quests for a UTC day as bits 0 to 2; seven means all three.
    function questMaskOf(address player, uint32 day) external view returns (uint8) {
        return questMask[player][day];
    }

    /// @notice Stored consecutive full-quest-day streak; lazily updated on a new full day.
    function streakOf(address player) external view returns (uint256) {
        return streak[player];
    }

    /// @notice Most recent full-quest UTC day; defaults to zero before any completion.
    function lastFullDayOf(address player) external view returns (uint32) {
        return lastFullDay[player];
    }

    /// @notice Whether this globally unique score nonce has already been consumed.
    function isNonceUsed(uint256 nonce) external view returns (bool) {
        return usedNonce[nonce];
    }

    /// @notice Finalized winners in one-based rank order (array indices start at zero).
    function winnersOf(uint32 week) external view returns (address[] memory) {
        return weekWinners[week];
    }

    /// @dev OpenZeppelin rejects malformed signatures; other non-signer signatures revert here.
    function _requireSignature(bytes32 structHash, bytes calldata sig) private view {
        if (ECDSA.recover(_hashTypedDataV4(structHash), sig) != signer) revert InvalidSignature();
    }

    /// @dev Consumes the global nonce before any score or daily accounting change. Reverts
    ///      restore the nonce too. Fixed-size ABI fields match SCORE_TYPEHASH exactly.
    function _submit(Score calldata s, bytes calldata sig) private {
        if (block.timestamp > s.expires) revert SignatureExpired();
        if (s.week != currentWeek()) revert InvalidWeek();
        if (!joined[s.week][s.player]) revert NotJoined();
        if (usedNonce[s.nonce]) revert NonceAlreadyUsed();
        usedNonce[s.nonce] = true;
        _requireSignature(keccak256(abi.encode(
            SCORE_TYPEHASH, s.player, s.week, s.kind, s.id, s.points, s.day, s.nonce, s.expires
        )), sig);
        if (s.day != today()) revert InvalidDay();

        uint16 award = s.points;
        if (s.kind == 1) {
            if (s.points == 0 || s.points > 500) revert InvalidPoints();
            uint256 total = wavePoints[s.player][s.day] + s.points;
            if (total > 4000) revert DailyCapExceeded();
            wavePoints[s.player][s.day] = total;
        } else if (s.kind == 2) {
            award = _quest(s);
        } else if (s.kind == 3) {
            if (!isRaidDay(s.day)) revert NotRaidDay();
            if (s.points == 0 || s.points > 300) revert InvalidPoints();
            uint256 total = raidDamagePoints[s.player][s.day] + s.points;
            if (total > 900) revert DailyCapExceeded();
            raidDamagePoints[s.player][s.day] = total;
        } else if (s.kind == 4) {
            if (!isRaidDay(s.day)) revert NotRaidDay();
            if (s.points != 100 && s.points != 60 && s.points != 40 && s.points != 20) revert InvalidPoints();
            if (rankBonusClaimed[s.player][s.day]) revert RankBonusAlreadyClaimed();
            rankBonusClaimed[s.player][s.day] = true;
        } else if (s.kind == 5) {
            if (s.id >= 2) revert InvalidId();
            if (s.points == 0 || s.points > 20) revert InvalidPoints();
            uint256 gameTotal = minigamePoints[s.player][s.day][s.id] + s.points;
            uint256 dayTotal = minigameDailyPoints[s.player][s.day] + s.points;
            if (gameTotal > 20 || dayTotal > 40) revert DailyCapExceeded();
            minigamePoints[s.player][s.day][s.id] = gameTotal;
            minigameDailyPoints[s.player][s.day] = dayTotal;
        } else {
            revert InvalidKind();
        }

        uint256 totalScore = score[s.week][s.player] + award;
        score[s.week][s.player] = totalScore;
        lastAt[s.week][s.player] = block.timestamp;
        emit ScoreAdded(s.week, s.player, s.kind, s.id, award, totalScore);
    }

    /// @dev Quest state and streak persist across weeks. Bonuses add tournament points only,
    ///      never USDC. Checking day != 0 avoids underflow at the Unix epoch.
    function _quest(Score calldata s) private returns (uint16 award) {
        if (s.id >= 3) revert InvalidId();
        if (s.points != 10) revert InvalidPoints();
        uint8 bit = uint8(1) << s.id;
        uint8 mask = questMask[s.player][s.day];
        if ((mask & bit) != 0) revert QuestAlreadyDone();
        mask |= bit;
        questMask[s.player][s.day] = mask;
        award = 10;
        if (mask == 7) {
            award += 50;
            if (s.day != 0 && lastFullDay[s.player] == s.day - 1) {
                streak[s.player] += 1;
            } else {
                streak[s.player] = 1;
            }
            lastFullDay[s.player] = s.day;
            if (streak[s.player] % 3 == 0) award += 100;
        }
    }
}
