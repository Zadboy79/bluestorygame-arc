// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {ArcTournament} from "../ArcTournament.sol";

/// @dev Minimal six-decimal ERC-20 used as TEST USDC.
contract MockUSDC {
    uint8 public constant decimals = 6;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);

    function mint(address to, uint256 a) external {
        balanceOf[to] += a;
    }

    function approve(address s, uint256 a) external returns (bool) {
        allowance[msg.sender][s] = a;
        return true;
    }

    function transfer(address to, uint256 a) external returns (bool) {
        _move(msg.sender, to, a);
        return true;
    }

    function transferFrom(address f, address to, uint256 a) external returns (bool) {
        uint256 al = allowance[f][msg.sender];
        require(al >= a, "allowance");
        allowance[f][msg.sender] = al - a;
        _move(f, to, a);
        return true;
    }

    function _move(address f, address to, uint256 a) internal {
        require(balanceOf[f] >= a, "balance");
        balanceOf[f] -= a;
        balanceOf[to] += a;
        emit Transfer(f, to, a);
    }
}

contract ArcTournamentTest is Test {
    uint256 internal constant WED = 1798632000; // 2026-12-30 12:00 UTC
    uint256 internal constant SAT = 1798891200; // 2027-01-02 12:00 UTC
    uint256 internal constant FEE = 100_000;
    uint32 internal constant W = 2973;
    uint256 internal constant SIGNER_PK = 0xA11CE5;
    bytes32 internal constant DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");

    MockUSDC internal usdc;
    ArcTournament internal t;
    address internal signerAddr;
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal stranger = makeAddr("stranger");
    uint256 internal nonce;
    address[] internal ps;

    function setUp() public {
        vm.warp(WED);
        signerAddr = vm.addr(SIGNER_PK);
        usdc = new MockUSDC();
        t = new ArcTournament(address(usdc), signerAddr);
    }

    // ───────────────────────── helpers ─────────────────────────

    function _today() internal view returns (uint256) {
        return block.timestamp / 1 days;
    }

    function _join(address p) internal {
        usdc.mint(p, FEE);
        vm.startPrank(p);
        usdc.approve(address(t), FEE);
        t.join();
        vm.stopPrank();
    }

    function _signStruct(bytes32 structHash, uint256 pk) internal view returns (bytes memory) {
        bytes32 ds = keccak256(
            abi.encode(DOMAIN_TYPEHASH, keccak256("ArcTournament"), keccak256("1"), block.chainid, address(t))
        );
        (uint8 v, bytes32 r, bytes32 s_) = vm.sign(pk, keccak256(abi.encodePacked("\x19\x01", ds, structHash)));
        return abi.encodePacked(r, s_, v);
    }

    function _signScore(ArcTournament.Score memory s, uint256 pk) internal view returns (bytes memory) {
        bytes32 sh = keccak256(
            abi.encode(t.SCORE_TYPEHASH(), s.player, s.week, s.kind, s.id, s.points, s.day, s.nonce, s.expires)
        );
        return _signStruct(sh, pk);
    }

    function _signResult(uint32 week, address[] memory w, uint256 pk) internal view returns (bytes memory) {
        bytes32 sh = keccak256(abi.encode(t.RESULT_TYPEHASH(), week, keccak256(abi.encodePacked(w))));
        return _signStruct(sh, pk);
    }

    function _build(address p, uint8 kind, uint8 id, uint16 pts, uint256 day)
        internal
        returns (ArcTournament.Score memory s, bytes memory sig)
    {
        s = ArcTournament.Score({
            player: p,
            week: t.currentWeek(),
            kind: kind,
            id: id,
            points: pts,
            day: uint32(day),
            nonce: ++nonce,
            expires: uint64(block.timestamp + 1 hours)
        });
        sig = _signScore(s, SIGNER_PK);
    }

    function _send(address p, uint8 kind, uint8 id, uint16 pts) internal {
        (ArcTournament.Score memory s, bytes memory sig) = _build(p, kind, id, pts, _today());
        t.submit(s, sig);
    }

    function _sendOnDay(address p, uint8 kind, uint8 id, uint16 pts, uint256 day) internal {
        (ArcTournament.Score memory s, bytes memory sig) = _build(p, kind, id, pts, day);
        t.submit(s, sig);
    }

    function _sendRevert(bytes4 err, address p, uint8 kind, uint8 id, uint16 pts) internal {
        (ArcTournament.Score memory s, bytes memory sig) = _build(p, kind, id, pts, _today());
        vm.expectRevert(err);
        t.submit(s, sig);
    }

    function _fullDay(address p) internal {
        _send(p, 2, 0, 10);
        _send(p, 2, 1, 10);
        _send(p, 2, 2, 10);
    }

    // ───────────────────────── deployment / join ─────────────────────────

    function test_Constructor_StoresConfigAndDomain() public view {
        assertEq(address(t.usdc()), address(usdc));
        assertEq(t.signer(), signerAddr);
        (, string memory name, string memory version,, address vc,,) = t.eip712Domain();
        assertEq(name, "ArcTournament");
        assertEq(version, "1");
        assertEq(vc, address(t));
        assertEq(t.currentWeek(), W);
    }

    function test_Constructor_RevertsOnZeroAddresses() public {
        vm.expectRevert(ArcTournament.ZeroAddress.selector);
        new ArcTournament(address(0), signerAddr);
        vm.expectRevert(ArcTournament.ZeroAddress.selector);
        new ArcTournament(address(usdc), address(0));
    }

    function test_Join_PullsExactFeeAndGrowsPool() public {
        usdc.mint(alice, FEE);
        vm.startPrank(alice);
        usdc.approve(address(t), FEE);
        vm.expectEmit(true, true, false, true, address(t));
        emit ArcTournament.Joined(W, alice);
        t.join();
        vm.stopPrank();
        assertEq(usdc.balanceOf(alice), 0);
        assertEq(usdc.balanceOf(address(t)), 100000);
        assertEq(t.poolOf(W), 100000);
        assertEq(t.playerCount(W), 1);
        assertEq(t.playerAt(W, 0), alice);
        assertTrue(t.isJoined(W, alice));
        _join(bob);
        assertEq(t.poolOf(W), 200000);
        assertEq(t.playerCount(W), 2);
        assertEq(t.playersPage(W, 1, 5)[0], bob);
    }

    function test_Join_CannotJoinTwice() public {
        _join(alice);
        usdc.mint(alice, FEE);
        vm.startPrank(alice);
        usdc.approve(address(t), FEE);
        vm.expectRevert(ArcTournament.AlreadyJoined.selector);
        t.join();
        vm.stopPrank();
        assertEq(t.playerCount(W), 1);
        assertEq(t.poolOf(W), FEE);
    }

    function test_Join_RevertsWithoutAllowance() public {
        usdc.mint(alice, FEE);
        vm.prank(alice);
        vm.expectRevert();
        t.join();
        assertFalse(t.isJoined(W, alice));
    }

    function test_Join_NextWeekAllowedAgain() public {
        _join(alice);
        vm.warp(t.weekEnd(W) + 1);
        _join(alice);
        assertTrue(t.isJoined(W + 1, alice));
        assertEq(t.poolOf(W + 1), FEE);
        assertEq(t.poolOf(W), FEE);
    }

    function test_TimeHelpers() public view {
        assertTrue(t.isRaidDay(_today() + 3)); // Saturday
        assertFalse(t.isRaidDay(_today()));
        assertEq(t.weekEnd(W) - t.weekStart(W), 7 days);
        assertTrue(t.isRaidDay(SAT / 1 days));
    }

    // ───────────────────────── signature / validity ─────────────────────────

    function test_Submit_NotJoinedReverts() public {
        _sendRevert(ArcTournament.NotJoined.selector, alice, 1, 0, 100);
    }

    function test_Submit_ValidSignatureAddsScoreAndEmits() public {
        _join(alice);
        (ArcTournament.Score memory s, bytes memory sig) = _build(alice, 1, 0, 100, _today());
        vm.expectEmit(true, true, false, true, address(t));
        emit ArcTournament.ScoreAdded(W, alice, 1, 0, 100, 100);
        t.submit(s, sig);
        assertEq(t.scoreOf(W, alice), 100);
        assertEq(t.lastScoreAt(W, alice), block.timestamp);
        assertTrue(t.isNonceUsed(s.nonce));
    }

    function test_Submit_GarbageSignatureReverts() public {
        _join(alice);
        (ArcTournament.Score memory s,) = _build(alice, 1, 0, 100, _today());
        vm.expectRevert();
        t.submit(s, hex"1234");
        assertEq(t.scoreOf(W, alice), 0);
    }

    function test_Submit_WrongSignerReverts() public {
        _join(alice);
        (ArcTournament.Score memory s,) = _build(alice, 1, 0, 100, _today());
        bytes memory bad = _signScore(s, 0xBAD);
        vm.expectRevert(ArcTournament.InvalidSignature.selector);
        t.submit(s, bad);
    }

    function test_Submit_TamperedPayloadReverts() public {
        _join(alice);
        (ArcTournament.Score memory s, bytes memory sig) = _build(alice, 1, 0, 100, _today());
        s.points = 200;
        vm.expectRevert(ArcTournament.InvalidSignature.selector);
        t.submit(s, sig);
    }

    function test_Submit_ReplayedNonceReverts() public {
        _join(alice);
        (ArcTournament.Score memory s, bytes memory sig) = _build(alice, 1, 0, 100, _today());
        t.submit(s, sig);
        vm.expectRevert(ArcTournament.NonceAlreadyUsed.selector);
        t.submit(s, sig);
        assertEq(t.scoreOf(W, alice), 100);
    }

    function test_Submit_NonceIsGlobalAcrossPlayers() public {
        _join(alice);
        _join(bob);
        (ArcTournament.Score memory s, bytes memory sig) = _build(alice, 1, 0, 100, _today());
        t.submit(s, sig);
        ArcTournament.Score memory s2 = s;
        s2.player = bob;
        bytes memory sig2 = _signScore(s2, SIGNER_PK);
        vm.expectRevert(ArcTournament.NonceAlreadyUsed.selector);
        t.submit(s2, sig2);
    }

    function test_Submit_ExpiredReverts_BoundaryOk() public {
        _join(alice);
        (ArcTournament.Score memory s,) = _build(alice, 1, 0, 100, _today());
        s.expires = uint64(block.timestamp - 1);
        bytes memory sig = _signScore(s, SIGNER_PK);
        vm.expectRevert(ArcTournament.SignatureExpired.selector);
        t.submit(s, sig);

        (ArcTournament.Score memory s2,) = _build(alice, 1, 0, 100, _today());
        s2.expires = uint64(block.timestamp);
        t.submit(s2, _signScore(s2, SIGNER_PK));
        assertEq(t.scoreOf(W, alice), 100);
    }

    function test_Submit_WrongWeekReverts() public {
        _join(alice);
        (ArcTournament.Score memory s,) = _build(alice, 1, 0, 100, _today());
        s.week = W - 1;
        bytes memory sig = _signScore(s, SIGNER_PK);
        vm.expectRevert(ArcTournament.InvalidWeek.selector);
        t.submit(s, sig);
        s.week = W + 1;
        sig = _signScore(s, SIGNER_PK);
        vm.expectRevert(ArcTournament.InvalidWeek.selector);
        t.submit(s, sig);
    }

    function test_Submit_WrongDayReverts() public {
        _join(alice);
        (ArcTournament.Score memory s, bytes memory sig) = _build(alice, 1, 0, 100, _today() - 1);
        vm.expectRevert(ArcTournament.InvalidDay.selector);
        t.submit(s, sig);
        (s, sig) = _build(alice, 1, 0, 100, _today() + 1);
        vm.expectRevert(ArcTournament.InvalidDay.selector);
        t.submit(s, sig);
        // failed submit rolled back the nonce too
        assertFalse(t.isNonceUsed(s.nonce));
    }

    function test_Submit_InvalidKindReverts() public {
        _join(alice);
        _sendRevert(ArcTournament.InvalidKind.selector, alice, 0, 0, 10);
        _sendRevert(ArcTournament.InvalidKind.selector, alice, 6, 0, 10);
    }

    // ───────────────────────── wave ─────────────────────────

    function test_Wave_CapsPerSubmission() public {
        _join(alice);
        _send(alice, 1, 0, 500);
        assertEq(t.wavePoints(alice, uint32(_today())), 500);
        _sendRevert(ArcTournament.InvalidPoints.selector, alice, 1, 0, 501);
        _sendRevert(ArcTournament.InvalidPoints.selector, alice, 1, 0, 0);
        assertEq(t.scoreOf(W, alice), 500);
    }

    function test_Wave_DailyCap4000ResetsNextDay() public {
        _join(alice);
        for (uint256 i; i < 8; ++i) {
            _send(alice, 1, 0, 500);
        }
        assertEq(t.scoreOf(W, alice), 4000);
        _sendRevert(ArcTournament.DailyCapExceeded.selector, alice, 1, 0, 1);
        vm.warp(WED + 1 days);
        _send(alice, 1, 0, 500);
        assertEq(t.scoreOf(W, alice), 4500);
    }

    function testFuzz_Wave_AccumulatesPoints(uint16 a, uint16 b) public {
        a = uint16(bound(a, 1, 500));
        b = uint16(bound(b, 1, 500));
        _join(alice);
        _send(alice, 1, 0, a);
        _send(alice, 1, 0, b);
        assertEq(t.scoreOf(W, alice), uint256(a) + b);
        assertEq(t.wavePoints(alice, uint32(_today())), uint256(a) + b);
    }

    // ───────────────────────── quests ─────────────────────────

    function test_Quest_EachIdOncePerDayTenPoints() public {
        _join(alice);
        _send(alice, 2, 0, 10);
        assertEq(t.scoreOf(W, alice), 10);
        assertEq(t.questMaskOf(alice, uint32(_today())), 1);
        _sendRevert(ArcTournament.QuestAlreadyDone.selector, alice, 2, 0, 10);
        _send(alice, 2, 1, 10);
        assertEq(t.scoreOf(W, alice), 20);
        // next day the same id is available again
        vm.warp(WED + 1 days);
        _send(alice, 2, 0, 10);
        assertEq(t.scoreOf(W, alice), 30);
    }

    function test_Quest_InvalidIdAndPoints() public {
        _join(alice);
        _sendRevert(ArcTournament.InvalidId.selector, alice, 2, 3, 10);
        _sendRevert(ArcTournament.InvalidPoints.selector, alice, 2, 0, 11);
        _sendRevert(ArcTournament.InvalidPoints.selector, alice, 2, 0, 0);
    }

    function test_Quest_AllThreeAwards10_10_60() public {
        _join(alice);
        _send(alice, 2, 0, 10);
        _send(alice, 2, 1, 10);
        (ArcTournament.Score memory s, bytes memory sig) = _build(alice, 2, 2, 10, _today());
        vm.expectEmit(true, true, false, true, address(t));
        emit ArcTournament.ScoreAdded(W, alice, 2, 2, 60, 80);
        t.submit(s, sig);
        assertEq(t.scoreOf(W, alice), 80);
        assertEq(t.questMaskOf(alice, uint32(_today())), 7);
        assertEq(t.streakOf(alice), 1);
        assertEq(t.lastFullDayOf(alice), uint32(_today()));
    }

    function test_Quest_ThreeDayStreakAdds100OnThirdDay() public {
        _join(alice);
        _fullDay(alice);
        assertEq(t.scoreOf(W, alice), 80);
        vm.warp(WED + 1 days);
        _fullDay(alice);
        assertEq(t.scoreOf(W, alice), 160);
        assertEq(t.streakOf(alice), 2);
        vm.warp(WED + 2 days);
        _send(alice, 2, 0, 10);
        _send(alice, 2, 1, 10);
        (ArcTournament.Score memory s, bytes memory sig) = _build(alice, 2, 2, 10, _today());
        vm.expectEmit(true, true, false, true, address(t));
        emit ArcTournament.ScoreAdded(W, alice, 2, 2, 160, 340);
        t.submit(s, sig);
        assertEq(t.scoreOf(W, alice), 340);
        assertEq(t.streakOf(alice), 3);
    }

    function test_Quest_SkippedDayResetsStreak() public {
        _join(alice);
        _fullDay(alice);
        vm.warp(WED + 1 days);
        _fullDay(alice);
        assertEq(t.streakOf(alice), 2);
        vm.warp(WED + 3 days); // skip Friday
        _fullDay(alice);
        assertEq(t.streakOf(alice), 1);
        assertEq(t.scoreOf(W, alice), 80 + 80 + 80);
    }

    // ───────────────────────── raid ─────────────────────────

    function test_Raid_WeekdayRevertsForDamageAndRank() public {
        _join(alice);
        _sendRevert(ArcTournament.NotRaidDay.selector, alice, 3, 0, 100);
        _sendRevert(ArcTournament.NotRaidDay.selector, alice, 4, 0, 100);
    }

    function test_Raid_DamageCapsOnSaturday() public {
        vm.warp(SAT);
        _join(alice);
        _send(alice, 3, 0, 300);
        assertEq(t.raidDamagePoints(alice, uint32(_today())), 300);
        _sendRevert(ArcTournament.InvalidPoints.selector, alice, 3, 0, 301);
        _sendRevert(ArcTournament.InvalidPoints.selector, alice, 3, 0, 0);
        _send(alice, 3, 0, 300);
        _send(alice, 3, 0, 300);
        assertEq(t.scoreOf(W, alice), 900);
        _sendRevert(ArcTournament.DailyCapExceeded.selector, alice, 3, 0, 1);
        // Sunday is a raid day too and has a fresh cap
        vm.warp(SAT + 1 days);
        _send(alice, 3, 0, 300);
        assertEq(t.scoreOf(W, alice), 1200);
    }

    function test_Raid_RankBonusAllowedValues() public {
        vm.warp(SAT);
        uint16[4] memory vals = [uint16(100), 60, 40, 20];
        for (uint256 i; i < 4; ++i) {
            address p = address(uint160(0x2000 + i));
            _join(p);
            _send(p, 4, 0, vals[i]);
            assertEq(t.scoreOf(W, p), vals[i]);
            assertTrue(t.rankBonusClaimed(p, uint32(_today())));
        }
    }

    function test_Raid_RankBonusInvalidValuesRevert() public {
        vm.warp(SAT);
        _join(alice);
        _sendRevert(ArcTournament.InvalidPoints.selector, alice, 4, 0, 50);
        _sendRevert(ArcTournament.InvalidPoints.selector, alice, 4, 0, 0);
        _sendRevert(ArcTournament.InvalidPoints.selector, alice, 4, 0, 101);
        _sendRevert(ArcTournament.InvalidPoints.selector, alice, 4, 0, 10);
        assertEq(t.scoreOf(W, alice), 0);
    }

    function test_Raid_RankBonusOncePerDay() public {
        vm.warp(SAT);
        _join(alice);
        _send(alice, 4, 0, 100);
        _sendRevert(ArcTournament.RankBonusAlreadyClaimed.selector, alice, 4, 0, 20);
        assertEq(t.scoreOf(W, alice), 100);
        vm.warp(SAT + 1 days);
        _send(alice, 4, 0, 60);
        assertEq(t.scoreOf(W, alice), 160);
    }

    // ───────────────────────── minigames ─────────────────────────

    function test_Minigame_CapsPerGameAndPerDay() public {
        _join(alice);
        _send(alice, 5, 0, 20);
        _sendRevert(ArcTournament.DailyCapExceeded.selector, alice, 5, 0, 1);
        _send(alice, 5, 1, 15);
        _send(alice, 5, 1, 5);
        _sendRevert(ArcTournament.DailyCapExceeded.selector, alice, 5, 1, 1);
        assertEq(t.minigamePoints(alice, uint32(_today()), 0), 20);
        assertEq(t.minigamePoints(alice, uint32(_today()), 1), 20);
        assertEq(t.minigameDailyPoints(alice, uint32(_today())), 40);
        assertEq(t.scoreOf(W, alice), 40);
        vm.warp(WED + 1 days);
        _send(alice, 5, 0, 20);
        assertEq(t.scoreOf(W, alice), 60);
    }

    function test_Minigame_InvalidIdAndPoints() public {
        _join(alice);
        _sendRevert(ArcTournament.InvalidId.selector, alice, 5, 2, 10);
        _sendRevert(ArcTournament.InvalidPoints.selector, alice, 5, 0, 21);
        _sendRevert(ArcTournament.InvalidPoints.selector, alice, 5, 0, 0);
    }

    // ───────────────────────── submitMany ─────────────────────────

    function _batch(uint256 n) internal pure returns (ArcTournament.Score[] memory l, bytes[] memory g) {
        l = new ArcTournament.Score[](n);
        g = new bytes[](n);
    }

    function test_SubmitMany_AppliesInOrder() public {
        _join(alice);
        (ArcTournament.Score[] memory l, bytes[] memory g) = _batch(3);
        for (uint8 i; i < 3; ++i) {
            (l[i], g[i]) = _build(alice, 2, i, 10, _today());
        }
        vm.expectEmit(true, true, false, true, address(t));
        emit ArcTournament.ScoreAdded(W, alice, 2, 0, 10, 10);
        vm.expectEmit(true, true, false, true, address(t));
        emit ArcTournament.ScoreAdded(W, alice, 2, 1, 10, 20);
        vm.expectEmit(true, true, false, true, address(t));
        emit ArcTournament.ScoreAdded(W, alice, 2, 2, 60, 80);
        t.submitMany(l, g);
        assertEq(t.scoreOf(W, alice), 80);
    }

    function test_SubmitMany_AtomicOnFailure() public {
        _join(alice);
        (ArcTournament.Score[] memory l, bytes[] memory g) = _batch(2);
        (l[0], g[0]) = _build(alice, 1, 0, 100, _today());
        (l[1], g[1]) = _build(alice, 1, 0, 600, _today());
        vm.expectRevert(ArcTournament.InvalidPoints.selector);
        t.submitMany(l, g);
        assertEq(t.scoreOf(W, alice), 0);
        assertEq(t.wavePoints(alice, uint32(_today())), 0);
        assertFalse(t.isNonceUsed(l[0].nonce));
    }

    function test_SubmitMany_DuplicateInBatchReverts() public {
        _join(alice);
        (ArcTournament.Score[] memory l, bytes[] memory g) = _batch(2);
        (l[0], g[0]) = _build(alice, 2, 0, 10, _today());
        (l[1], g[1]) = _build(alice, 2, 0, 10, _today());
        vm.expectRevert(ArcTournament.QuestAlreadyDone.selector);
        t.submitMany(l, g);
        l[1] = l[0];
        g[1] = g[0];
        vm.expectRevert(ArcTournament.NonceAlreadyUsed.selector);
        t.submitMany(l, g);
    }

    function test_SubmitMany_LengthAndSizeLimits() public {
        (ArcTournament.Score[] memory l, bytes[] memory g) = _batch(2);
        bytes[] memory g1 = new bytes[](1);
        vm.expectRevert(ArcTournament.LengthMismatch.selector);
        t.submitMany(l, g1);
        (l, g) = _batch(21);
        vm.expectRevert(ArcTournament.BatchTooLarge.selector);
        t.submitMany(l, g);
        (l, g) = _batch(0);
        t.submitMany(l, g); // empty no-op
    }

    function test_SubmitMany_MaxBatchOf20Works() public {
        _join(alice);
        (ArcTournament.Score[] memory l, bytes[] memory g) = _batch(20);
        for (uint256 i; i < 20; ++i) {
            (l[i], g[i]) = _build(alice, 1, 0, 100, _today());
        }
        t.submitMany(l, g);
        assertEq(t.scoreOf(W, alice), 2000);
    }

    // ───────────────────────── finalize helpers ─────────────────────────

    /// @dev n players join week W; player i scores 500 - 20*i (strictly descending).
    function _setupWeek(uint256 n) internal {
        for (uint256 i; i < n; ++i) {
            address p = address(uint160(0x1000 + i));
            ps.push(p);
            _join(p);
            _send(p, 1, 0, uint16(500 - 20 * i));
        }
    }

    function _top(uint256 k) internal view returns (address[] memory r) {
        r = new address[](k);
        for (uint256 i; i < k; ++i) {
            r[i] = ps[i];
        }
    }

    function _endWeek() internal {
        vm.warp(t.weekEnd(W) + 1 hours);
    }

    function _fin(address[] memory w) internal {
        bytes memory sig = _signResult(W, w, SIGNER_PK);
        t.finalize(W, w, sig);
    }

    function _claim(address p) internal returns (uint256 got) {
        uint256 before_ = usdc.balanceOf(p);
        vm.prank(p);
        t.claim(W);
        got = usdc.balanceOf(p) - before_;
    }

    /// @dev Contract balance must cover every week that can still pay out: for each non-rolled
    ///      week up to the current one, accounted pool minus already paid (the open week's pool is
    ///      its full pool; finalized weeks hold allocated prizes minus paid).
    function _sumPayable() internal view returns (uint256 sum) {
        uint32 cur = t.currentWeek();
        for (uint32 w = W; w <= cur; ++w) {
            if (t.rolled(w)) continue;
            sum += t.poolOf(w) - t.paid(w);
        }
    }

    function _assertSolvent() internal view {
        assertGe(usdc.balanceOf(address(t)), _sumPayable(), "contract underfunded");
    }

    // ───────────────────────── finalize ─────────────────────────

    function test_Finalize_RevertsBeforeWeekEnded() public {
        _setupWeek(3);
        address[] memory w = _top(3);
        bytes memory sig = _signResult(W, w, SIGNER_PK);
        vm.expectRevert(ArcTournament.WeekNotEnded.selector);
        t.finalize(W, w, sig);
        sig = _signResult(W + 1, w, SIGNER_PK);
        vm.expectRevert(ArcTournament.WeekNotEnded.selector);
        t.finalize(W + 1, w, sig);
    }

    function test_Finalize_RequiresServerSignature() public {
        _setupWeek(3);
        _endWeek();
        address[] memory w = _top(3);
        bytes memory bad = _signResult(W, w, 0xBAD);
        vm.expectRevert(ArcTournament.InvalidSignature.selector);
        t.finalize(W, w, bad);
        // signature over a different list does not authorise this list
        bytes memory other = _signResult(W, _top(2), SIGNER_PK);
        vm.expectRevert(ArcTournament.InvalidSignature.selector);
        t.finalize(W, w, other);
        // signature for a different week does not authorise this week
        bytes memory otherWeek = _signResult(W + 1, w, SIGNER_PK);
        vm.expectRevert(ArcTournament.InvalidSignature.selector);
        t.finalize(W, w, otherWeek);
        assertFalse(t.finalized(W));
    }

    function test_Finalize_RejectsBadOrder() public {
        _setupWeek(3);
        _endWeek();
        address[] memory w = new address[](3);
        w[0] = ps[1];
        w[1] = ps[0];
        w[2] = ps[2];
        bytes memory sig = _signResult(W, w, SIGNER_PK);
        vm.expectRevert(ArcTournament.InvalidOrdering.selector);
        t.finalize(W, w, sig);
    }

    function test_Finalize_TieBreaksByEarlierLastScore() public {
        _join(alice);
        _join(bob);
        _send(alice, 1, 0, 100);
        vm.warp(block.timestamp + 10);
        _send(bob, 1, 0, 100);
        _endWeek();
        address[] memory good = new address[](2);
        good[0] = alice;
        good[1] = bob;
        address[] memory bad = new address[](2);
        bad[0] = bob;
        bad[1] = alice;
        bytes memory sigBad = _signResult(W, bad, SIGNER_PK);
        vm.expectRevert(ArcTournament.InvalidOrdering.selector);
        t.finalize(W, bad, sigBad);
        _fin(good);
        assertEq(t.rankOf(W, alice), 1);
        assertEq(t.rankOf(W, bob), 2);
    }

    function test_Finalize_RejectsDuplicates() public {
        _setupWeek(3);
        _endWeek();
        address[] memory w = new address[](2);
        w[0] = ps[0];
        w[1] = ps[0];
        bytes memory sig = _signResult(W, w, SIGNER_PK);
        vm.expectRevert(ArcTournament.DuplicateWinner.selector);
        t.finalize(W, w, sig);
    }

    function test_Finalize_RejectsNonJoinedAndZeroScore() public {
        _setupWeek(2);
        address idle = makeAddr("idle");
        _join(idle); // joined, never scored
        _endWeek();
        address[] memory w = new address[](2);
        w[0] = ps[0];
        w[1] = stranger;
        bytes memory sig = _signResult(W, w, SIGNER_PK);
        vm.expectRevert(ArcTournament.NotJoined.selector);
        t.finalize(W, w, sig);
        w[1] = idle;
        sig = _signResult(W, w, SIGNER_PK);
        vm.expectRevert(ArcTournament.WinnerHasNoScore.selector);
        t.finalize(W, w, sig);
    }

    function test_Finalize_RejectsInvalidWinnerCount() public {
        _setupWeek(11);
        _endWeek();
        address[] memory none = new address[](0);
        vm.expectRevert(ArcTournament.InvalidWinnerCount.selector);
        t.finalize(W, none, hex"00");
        address[] memory eleven = _top(11);
        vm.expectRevert(ArcTournament.InvalidWinnerCount.selector);
        t.finalize(W, eleven, hex"00");
    }

    function test_Finalize_WorksOnlyOnce() public {
        _setupWeek(3);
        _endWeek();
        address[] memory w = _top(3);
        _fin(w);
        assertTrue(t.finalized(W));
        assertEq(t.finalizedAt(W), block.timestamp);
        bytes memory sig = _signResult(W, w, SIGNER_PK);
        vm.expectRevert(ArcTournament.AlreadyFinalized.selector);
        t.finalize(W, w, sig);
    }

    function test_Finalize_TenWinnerPrizesAndDustCarried() public {
        _setupWeek(10); // pool = 1_000_000
        _endWeek();
        address[] memory w = _top(10);
        bytes memory sig = _signResult(W, w, SIGNER_PK);
        vm.expectEmit(true, true, false, true, address(t));
        emit ArcTournament.Carried(W, W + 1, 3);
        vm.expectEmit(true, false, false, true, address(t));
        emit ArcTournament.Finalized(W, w);
        t.finalize(W, w, sig);
        assertEq(t.prizeFor(W, 1), 400_000);
        assertEq(t.prizeFor(W, 2), 250_000);
        assertEq(t.prizeFor(W, 3), 150_000);
        for (uint256 r = 4; r <= 10; ++r) {
            assertEq(t.prizeFor(W, r), 28_571);
        }
        assertEq(t.prizeFor(W, 0), 0);
        assertEq(t.prizeFor(W, 11), 0);
        assertEq(t.poolOf(W), 999_997);
        assertEq(t.poolOf(W + 1), 3);
        assertEq(t.winnersOf(W).length, 10);
        assertEq(t.rankOf(W, ps[9]), 10);
        _assertSolvent();
    }

    function test_Finalize_FewerWinnersCarryUnfilledToOpenWeek() public {
        _setupWeek(10);
        _endWeek();
        _join(alice); // open week W+1 already has a pool of 100_000
        address[] memory w = _top(3);
        bytes memory sig = _signResult(W, w, SIGNER_PK);
        vm.expectEmit(true, true, false, true, address(t));
        emit ArcTournament.Carried(W, W + 1, 200_000);
        t.finalize(W, w, sig);
        assertEq(t.poolOf(W), 800_000);
        assertEq(t.poolOf(W + 1), 300_000);
        // prizes keep using the pool at finalization
        assertEq(t.prizeFor(W, 1), 400_000);
        _assertSolvent();
    }

    function test_Finalize_SingleWinnerCarriesRest() public {
        _setupWeek(5);
        _endWeek();
        _fin(_top(1));
        assertEq(t.poolOf(W), 200_000);
        assertEq(t.poolOf(W + 1), 300_000);
    }

    // ───────────────────────── claim ─────────────────────────

    function test_Claim_RevertsBeforeFinalize() public {
        _setupWeek(3);
        _endWeek();
        vm.prank(ps[0]);
        vm.expectRevert(ArcTournament.NotFinalized.selector);
        t.claim(W);
    }

    function test_Claim_PaysPrizeForOnceOnlyToWinners() public {
        _setupWeek(10);
        _endWeek();
        _fin(_top(3));
        vm.expectEmit(true, true, false, true, address(t));
        emit ArcTournament.Claimed(W, ps[0], 400_000);
        assertEq(_claim(ps[0]), t.prizeFor(W, 1));
        assertEq(t.paid(W), 400_000);
        assertTrue(t.claimed(W, ps[0]));
        vm.prank(ps[0]);
        vm.expectRevert(ArcTournament.AlreadyClaimed.selector);
        t.claim(W);
        assertEq(_claim(ps[1]), 250_000);
        assertEq(_claim(ps[2]), 150_000);
        assertEq(t.paid(W), 800_000);
        vm.prank(ps[5]); // joined, scored, not listed
        vm.expectRevert(ArcTournament.NotWinner.selector);
        t.claim(W);
        vm.prank(stranger);
        vm.expectRevert(ArcTournament.NotWinner.selector);
        t.claim(W);
        _assertSolvent();
    }

    function test_Claim_WindowInclusiveThenClosed() public {
        _setupWeek(3);
        _endWeek();
        _fin(_top(3));
        uint256 deadline = t.weekEnd(W) + 21 days;
        vm.warp(deadline);
        assertEq(_claim(ps[0]), 120_000); // 40% of the 300_000 pool
        vm.warp(deadline + 1);
        vm.prank(ps[1]);
        vm.expectRevert(ArcTournament.ClaimWindowClosed.selector);
        t.claim(W);
    }

    // ───────────────────────── rollover ─────────────────────────

    function test_Rollover_RevertsWhileWindowOpen() public {
        _setupWeek(3);
        _endWeek();
        _fin(_top(3));
        vm.warp(t.weekEnd(W) + 21 days);
        vm.expectRevert(ArcTournament.ClaimWindowOpen.selector);
        t.rollover(W);
    }

    function test_Rollover_MovesUnpaidIntoOpenWeekOnce() public {
        _setupWeek(10);
        _endWeek();
        _fin(_top(3)); // pool[W] = 800_000, 200_000 carried to W+1
        _claim(ps[0]); // 400_000 paid
        vm.warp(t.weekEnd(W) + 21 days + 1);
        uint32 cur = t.currentWeek();
        assertEq(cur, W + 4);
        vm.expectEmit(true, true, false, true, address(t));
        emit ArcTournament.Rolled(W, cur, 400_000);
        t.rollover(W);
        assertTrue(t.rolled(W));
        assertEq(t.poolOf(cur), 400_000);
        vm.expectRevert(ArcTournament.AlreadyRolled.selector);
        t.rollover(W);
        assertEq(t.poolOf(cur), 400_000);
        // claims are closed so the rolled money cannot be paid twice
        vm.prank(ps[1]);
        vm.expectRevert(ArcTournament.ClaimWindowClosed.selector);
        t.claim(W);
        _assertSolvent();
    }

    function test_Rollover_NeverFinalizedWeekThenFinalizeReverts() public {
        _setupWeek(5);
        vm.warp(t.weekEnd(W) + 21 days + 1);
        uint32 cur = t.currentWeek();
        t.rollover(W);
        assertEq(t.poolOf(cur), 500_000);
        address[] memory w = _top(3);
        bytes memory sig = _signResult(W, w, SIGNER_PK);
        vm.expectRevert(ArcTournament.AlreadyRolled.selector);
        t.finalize(W, w, sig);
        _assertSolvent();
    }

    // ───────────────────────── end-to-end + invariant-style ─────────────────────────

    function test_EndToEnd_ContractAlwaysCoversPayableWeeks() public {
        _setupWeek(10);
        _assertSolvent();
        _endWeek();
        _join(alice);
        _join(bob); // open week W+1: 200_000 of its own
        _assertSolvent();
        _fin(_top(4));
        _assertSolvent();
        for (uint256 i; i < 4; ++i) {
            _claim(ps[i]);
            _assertSolvent();
        }
        assertEq(usdc.balanceOf(address(t)), _sumPayable()); // exact conservation
        vm.warp(t.weekEnd(W) + 21 days + 1);
        t.rollover(W);
        _assertSolvent();
        vm.warp(t.weekEnd(W + 1) + 21 days + 1);
        t.rollover(W + 1);
        _assertSolvent();
        assertEq(usdc.balanceOf(address(t)), _sumPayable());
        assertEq(usdc.balanceOf(address(t)), 1_200_000 - t.paid(W));
    }

    function testFuzz_Finalize_Conservation(uint8 nPlayers, uint8 nWin) public {
        uint256 n = bound(nPlayers, 1, 10);
        uint256 k = bound(nWin, 1, n);
        _setupWeek(n);
        _endWeek();
        _fin(_top(k));
        uint256 sum;
        for (uint256 r = 1; r <= k; ++r) {
            sum += t.prizeFor(W, r);
        }
        assertEq(sum, t.poolOf(W));
        assertEq(t.poolOf(W) + t.poolOf(W + 1), n * FEE);
        for (uint256 i; i < k; ++i) {
            assertEq(_claim(ps[i]), t.prizeFor(W, i + 1));
            _assertSolvent();
        }
        assertEq(usdc.balanceOf(address(t)), t.poolOf(W + 1));
    }
}
