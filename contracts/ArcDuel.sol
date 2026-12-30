// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @title Arc Duel
/// @notice Two-player, USDC-only stop-the-clock duels for Arc testnet.
/// @dev Scores are self-reported browser times, not attested gameplay. Commit-reveal
///      seals a claimed time; the elapsed-time check does not prove human play.
///      Configure the constructor with the canonical six-decimal USDC contract.
contract ArcDuel is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant ENTRY_FEE = 1_000_000;
    uint256 public constant FEE_BPS = 1000;
    uint256 public constant BPS = 10000;
    uint256 public constant TARGET_MS = 3000;
    uint256 public constant MAX_MS = 6000;
    uint256 public constant COMMIT_WINDOW = 5 minutes;
    uint256 public constant REVEAL_WINDOW = 2 minutes;

    enum Status { None, Waiting, Active, Revealing, Finished, Cancelled }
    enum Outcome { None, Scored, Forfeit, Draw, Void }

    struct Match {
        address p1;
        address p2;
        uint64 createdAt;
        uint64 startedAt;
        uint64 finishedAt;
        uint64 revealDeadline;
        Status status;
        Outcome outcome;
        address winner;
        uint32 p1Ms;
        uint32 p2Ms;
        bool p1Committed;
        bool p2Committed;
        bool p1Revealed;
        bool p2Revealed;
        uint64 p1CommittedAt;
        uint64 p2CommittedAt;
        uint128 prize;
    }

    /// @dev Earned records winner prizes awarded, including deferred payouts.
    struct Stats {
        uint32 played;
        uint32 wins;
        uint128 earned;
    }

    IERC20 public immutable usdc;
    uint256 public matchCount;
    mapping(uint256 => Match) internal matches;
    mapping(uint256 => mapping(address => bytes32)) internal commitments;
    mapping(address => Stats) public stats;
    address[] public players;
    mapping(address => bool) internal seen;
    uint256 public accruedFees;
    mapping(address => uint256) public pending;

    error ZeroAddress();
    error MatchNotFound(uint256 id);
    error InvalidStatus(uint256 id, Status actual);
    error NotPlayer();
    error NotCreator();
    error SelfJoin();
    error DeadlinePassed();
    error TimeoutUnavailable();
    error AlreadyCommitted();
    error EmptyCommitment();
    error AlreadyRevealed();
    error InvalidScore();
    error CommitmentMismatch();
    error ImplausibleTime();
    error NothingToWithdraw();

    event MatchCreated(uint256 indexed id, address indexed p1);
    event MatchJoined(uint256 indexed id, address indexed p2, uint64 startedAt);
    event MatchCancelled(uint256 indexed id, address indexed p1);
    event ScoreCommitted(uint256 indexed id, address indexed player);
    event ScoreRevealed(uint256 indexed id, address indexed player, uint32 ms);
    event MatchResolved(uint256 indexed id, address indexed winner, Outcome outcome, uint128 prize);
    event PayoutDeferred(address indexed to, uint256 amount);
    event PendingWithdrawn(address indexed player, uint256 amount);
    event FeesWithdrawn(address indexed to, uint256 amount);

    /// @param usdc_ Canonical USDC token address (six decimals).
    /// @param owner_ Initial owner; may withdraw accrued fees only.
    constructor(address usdc_, address owner_) Ownable(owner_) {
        // Ownable also rejects a zero owner before this constructor body runs.
        if (usdc_ == address(0) || owner_ == address(0)) revert ZeroAddress();
        usdc = IERC20(usdc_);
    }

    /// @notice Deposit 1 USDC and open a match. Approve this contract first.
    function createMatch() external nonReentrant returns (uint256 id) {
        id = ++matchCount;
        Match storage m = matches[id];
        m.p1 = msg.sender;
        m.createdAt = uint64(block.timestamp);
        m.status = Status.Waiting;
        _track(msg.sender);
        usdc.safeTransferFrom(msg.sender, address(this), ENTRY_FEE);
        emit MatchCreated(id, msg.sender);
    }

    /// @notice Join an open match with 1 USDC, starting its commit window.
    function joinMatch(uint256 id) external nonReentrant {
        Match storage m = _match(id);
        if (m.status != Status.Waiting) revert InvalidStatus(id, m.status);
        if (msg.sender == m.p1) revert SelfJoin();
        m.p2 = msg.sender;
        m.startedAt = uint64(block.timestamp);
        m.status = Status.Active;
        _track(msg.sender);
        usdc.safeTransferFrom(msg.sender, address(this), ENTRY_FEE);
        emit MatchJoined(id, msg.sender, m.startedAt);
    }

    /// @notice Creator may cancel an unjoined match; failed refunds become pending.
    function cancelMatch(uint256 id) external nonReentrant {
        Match storage m = _match(id);
        if (msg.sender != m.p1) revert NotCreator();
        if (m.status != Status.Waiting) revert InvalidStatus(id, m.status);
        m.status = Status.Cancelled;
        m.finishedAt = uint64(block.timestamp);
        emit MatchCancelled(id, msg.sender);
        _pay(m.p1, ENTRY_FEE);
    }

    /// @notice Seal a score before the commit window ends, once per player.
    /// @dev Use hashScore with a fresh, secret salt for each score.
    function commitScore(uint256 id, bytes32 commitment) external nonReentrant {
        Match storage m = _match(id);
        _requirePlayer(m);
        if (m.status != Status.Active) revert InvalidStatus(id, m.status);
        if (block.timestamp > uint256(m.startedAt) + COMMIT_WINDOW) revert DeadlinePassed();
        if (commitment == bytes32(0)) revert EmptyCommitment();
        if (msg.sender == m.p1) {
            if (m.p1Committed) revert AlreadyCommitted();
            m.p1Committed = true;
            m.p1CommittedAt = uint64(block.timestamp);
        } else {
            if (m.p2Committed) revert AlreadyCommitted();
            m.p2Committed = true;
            m.p2CommittedAt = uint64(block.timestamp);
        }
        commitments[id][msg.sender] = commitment;
        if (m.p1Committed && m.p2Committed) {
            m.status = Status.Revealing;
            m.revealDeadline = uint64(block.timestamp + REVEAL_WINDOW);
        }
        emit ScoreCommitted(id, msg.sender);
    }

    /// @notice Reveal a sealed score. The second reveal settles the match.
    function revealScore(uint256 id, uint32 ms, bytes32 salt) external nonReentrant {
        Match storage m = _match(id);
        _requirePlayer(m);
        if (m.status != Status.Revealing) revert InvalidStatus(id, m.status);
        if (block.timestamp > m.revealDeadline) revert DeadlinePassed();
        bool first = msg.sender == m.p1;
        if (first ? m.p1Revealed : m.p2Revealed) revert AlreadyRevealed();
        if (ms > MAX_MS) revert InvalidScore();
        if (hashScore(id, msg.sender, ms, salt) != commitments[id][msg.sender]) {
            revert CommitmentMismatch();
        }
        uint256 committedAt = first ? m.p1CommittedAt : m.p2CommittedAt;
        if (committedAt + 1 < uint256(m.startedAt) + uint256(ms) / 1000) {
            revert ImplausibleTime();
        }
        if (first) {
            m.p1Revealed = true;
            m.p1Ms = ms;
        } else {
            m.p2Revealed = true;
            m.p2Ms = ms;
        }
        emit ScoreRevealed(id, msg.sender, ms);
        if (m.p1Revealed && m.p2Revealed) {
            uint256 d1 = _deviation(m.p1Ms);
            uint256 d2 = _deviation(m.p2Ms);
            if (d1 == d2) _finish(id, m, Outcome.Draw, address(0));
            else _finish(id, m, Outcome.Scored, d1 < d2 ? m.p1 : m.p2);
        }
    }

    /// @notice Anyone may settle an expired commit or reveal window.
    function resolveTimeout(uint256 id) external nonReentrant {
        Match storage m = _match(id);
        bool p1Acted;
        bool p2Acted;
        if (m.status == Status.Active && block.timestamp > uint256(m.startedAt) + COMMIT_WINDOW) {
            p1Acted = m.p1Committed;
            p2Acted = m.p2Committed;
        } else if (m.status == Status.Revealing && block.timestamp > m.revealDeadline) {
            p1Acted = m.p1Revealed;
            p2Acted = m.p2Revealed;
        } else {
            revert TimeoutUnavailable();
        }
        if (p1Acted && p2Acted) revert TimeoutUnavailable();
        if (p1Acted || p2Acted) {
            _finish(id, m, Outcome.Forfeit, p1Acted ? m.p1 : m.p2);
        } else {
            _finish(id, m, Outcome.Void, address(0));
        }
    }

    /// @notice Retry all deferred payouts to your own address.
    /// @dev A failed transfer reverts and restores the pending balance.
    function withdrawPending() external nonReentrant {
        uint256 amount = pending[msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        pending[msg.sender] = 0;
        usdc.safeTransfer(msg.sender, amount);
        emit PendingWithdrawn(msg.sender, amount);
    }

    /// @notice Withdraw only earned protocol fees, never escrow or pending payouts.
    function withdrawFees(address to) external onlyOwner nonReentrant {
        if (to == address(0)) revert ZeroAddress();
        uint256 amount = accruedFees;
        if (amount == 0) revert NothingToWithdraw();
        accruedFees = 0;
        usdc.safeTransfer(to, amount);
        emit FeesWithdrawn(to, amount);
    }

    /// @notice Return a match; IDs start at 1. Nonexistent IDs revert.
    function getMatch(uint256 id) external view returns (Match memory) {
        return _match(id);
    }

    /// @notice Return up to count matches descending from min(fromId, matchCount).
    /// @dev fromId == 0 or count == 0 returns empty arrays. Stops at ID 1.
    function getMatches(uint256 fromId, uint256 count)
        external view returns (Match[] memory result, uint256[] memory ids)
    {
        uint256 start = fromId > matchCount ? matchCount : fromId;
        uint256 size = count > start ? start : count;
        result = new Match[](size);
        ids = new uint256[](size);
        for (uint256 i; i < size; ++i) {
            uint256 id = start - i;
            result[i] = matches[id];
            ids[i] = id;
        }
    }

    /// @notice Paginate players in first-participation order, not ranked order.
    /// @dev Frontends may sort the returned stats; out-of-range offsets return empty arrays.
    function getLeaderboard(uint256 offset, uint256 limit)
        external view returns (address[] memory addrs, Stats[] memory s)
    {
        uint256 size = offset < players.length ? players.length - offset : 0;
        if (size > limit) size = limit;
        addrs = new address[](size);
        s = new Stats[](size);
        for (uint256 i; i < size; ++i) {
            address player = players[offset + i];
            addrs[i] = player;
            s[i] = stats[player];
        }
    }

    /// @notice Number of unique participants, including creators of cancelled matches.
    function playerCount() external view returns (uint256) {
        return players.length;
    }

    /// @notice Read a sealed commitment; returns zero if no commitment exists.
    function commitmentOf(uint256 id, address player) external view returns (bytes32) {
        return commitments[id][player];
    }

    /// @notice Single source of truth for the frontend commitment encoding.
    function hashScore(uint256 id, address player, uint32 ms, bytes32 salt) public pure returns (bytes32) {
        return keccak256(abi.encodePacked(id, player, ms, salt));
    }

    function _match(uint256 id) internal view returns (Match storage m) {
        m = matches[id];
        if (m.status == Status.None) revert MatchNotFound(id);
    }

    function _requirePlayer(Match storage m) internal view {
        if (msg.sender != m.p1 && msg.sender != m.p2) revert NotPlayer();
    }

    function _track(address player) internal {
        if (!seen[player]) {
            seen[player] = true;
            players.push(player);
        }
    }

    function _deviation(uint32 ms) internal pure returns (uint256) {
        return ms >= TARGET_MS ? uint256(ms) - TARGET_MS : TARGET_MS - uint256(ms);
    }

    /// @dev All match, fee and statistic effects precede any payout interaction.
    function _finish(uint256 id, Match storage m, Outcome outcome, address winner) internal {
        m.status = Status.Finished;
        m.finishedAt = uint64(block.timestamp);
        m.outcome = outcome;
        m.winner = winner;
        if (outcome != Outcome.Void) {
            ++stats[m.p1].played;
            ++stats[m.p2].played;
        }
        if (winner != address(0)) {
            uint256 pot = 2 * ENTRY_FEE;
            uint256 fee = pot * FEE_BPS / BPS;
            uint128 prize = uint128(pot - fee);
            accruedFees += fee;
            m.prize = prize;
            ++stats[winner].wins;
            stats[winner].earned += prize;
        }
        emit MatchResolved(id, winner, outcome, m.prize);
        if (winner != address(0)) {
            _pay(winner, m.prize);
        } else {
            _pay(m.p1, ENTRY_FEE);
            _pay(m.p2, ENTRY_FEE);
        }
    }

    /// @dev USDC failures (e.g. a blocked recipient) defer rather than revert settlement.
    ///      Empty return data is accepted; malformed/false returns count as failure.
    function _pay(address to, uint256 amount) internal {
        (bool success, bytes memory result) = address(usdc).call(
            abi.encodeCall(IERC20.transfer, (to, amount))
        );
        bool paid = success && result.length == 0;
        if (success && result.length >= 32) {
            uint256 returned;
            assembly ("memory-safe") {
                returned := mload(add(result, 32))
            }
            paid = returned == 1;
        }
        if (!paid) {
            pending[to] += amount;
            emit PayoutDeferred(to, amount);
        }
    }
}
