// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "forge-std/Test.sol";
import "../src/CreatorNFT.sol";
import "../src/CreatorScoreOracle.sol";
import "../src/SocialStakeVault.sol";
import "../src/LendingPool.sol";
import "../src/SSTKToken.sol";
import "../src/libraries/LoanMath.sol";

/// @notice Mock USDC for testing (6 decimals like real USDC)
contract MockUSDC {
    string  public name     = "Mock USDC";
    string  public symbol   = "USDC";
    uint8   public decimals = 6;
    uint256 public totalSupply;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    function mint(address to, uint256 amt) external { balanceOf[to] += amt; totalSupply += amt; }
    function approve(address s, uint256 a) external returns (bool) { allowance[msg.sender][s] = a; return true; }
    function transfer(address to, uint256 a) external returns (bool) { balanceOf[msg.sender] -= a; balanceOf[to] += a; return true; }
    function transferFrom(address f, address t, uint256 a) external returns (bool) { allowance[f][msg.sender] -= a; balanceOf[f] -= a; balanceOf[t] += a; return true; }
}

contract SocialStakeTest is Test {
    MockUSDC           usdc;
    CreatorNFT         nft;
    CreatorScoreOracle oracle;
    SocialStakeVault   vault;
    LendingPool        pool;
    SSTKToken          sstk;

    address deployer = address(1);
    address creator1 = address(2);
    address lender1  = address(3);
    address treasury = address(4);

    function setUp() public {
        vm.startPrank(deployer);

        usdc   = new MockUSDC();
        nft    = new CreatorNFT();
        oracle = new CreatorScoreOracle(deployer);
        vault  = new SocialStakeVault(address(usdc), address(nft), address(oracle), treasury);
        pool   = new LendingPool(address(usdc));
        sstk   = new SSTKToken();

        // Wire
        nft.setVault(address(vault));
        oracle.setVault(address(vault));
        vault.setLendingPool(address(pool));
        pool.setVault(address(vault));

        vm.stopPrank();

        // Fund lender and deposit into Stable pool
        usdc.mint(lender1, 500_000e6);
        vm.startPrank(lender1);
        usdc.approve(address(pool), type(uint256).max);
        pool.deposit(0, 500_000e6);
        vm.stopPrank();
    }

    // ──── LoanMath ────

    function test_LoanMath_TotalOwed() public pure {
        // $10,000 at 10.50% for 6 months
        uint256 owed = LoanMath.totalOwed(10_000e6, 1050, 6);
        assertEq(owed, 10_525e6);
    }

    function test_LoanMath_MonthlyPayment() public pure {
        uint256 pay = LoanMath.monthlyPayment(10_000e6, 1050, 6);
        assertTrue(pay > 0);
        assertTrue(pay * 6 >= 10_525e6); // covers total owed
    }

    function test_LoanMath_OriginFee() public pure {
        uint256 fee = LoanMath.originFee(10_000e6, 150); // 1.50%
        assertEq(fee, 150e6);
    }

    // ──── CreatorNFT ────

    function test_Mint() public {
        vm.prank(deployer);
        uint256 id = nft.mint(creator1, "UCabc123", "TechVault", 2_400_000);

        assertEq(nft.ownerOf(id), creator1);
        assertEq(id, 1);
        assertEq(nft.totalSupply(), 1);

        (string memory ch,, uint256 subs,, bool locked) = nft.meta(id);
        assertEq(keccak256(bytes(ch)), keccak256(bytes("UCabc123")));
        assertEq(subs, 2_400_000);
        assertFalse(locked);
    }

    function test_Mint_DuplicateReverts() public {
        vm.startPrank(deployer);
        nft.mint(creator1, "UCabc123", "TechVault", 2_400_000);
        vm.expectRevert(bytes("already minted"));
        nft.mint(creator1, "UCabc123", "TechVault2", 100_000);
        vm.stopPrank();
    }

    function test_Lock_BlocksTransfer() public {
        vm.prank(deployer);
        uint256 id = nft.mint(creator1, "UCabc123", "TechVault", 2_400_000);

        vm.prank(address(vault));
        nft.lock(id);

        vm.prank(creator1);
        vm.expectRevert(bytes("locked"));
        nft.transferFrom(creator1, lender1, id);
    }

    function test_Unlock_AllowsTransfer() public {
        vm.prank(deployer);
        uint256 id = nft.mint(creator1, "UCabc123", "TechVault", 2_400_000);

        vm.prank(address(vault));
        nft.lock(id);

        vm.prank(address(vault));
        nft.unlock(id);

        vm.prank(creator1);
        nft.transferFrom(creator1, lender1, id);
        assertEq(nft.ownerOf(id), lender1);
    }

    // ──── Oracle ────

    function test_UpdateScore() public {
        vm.prank(deployer);
        nft.mint(creator1, "UCabc123", "TechVault", 2_400_000);

        vm.prank(deployer);
        oracle.updateScore(1, 92, 18_400e6);

        CreatorScoreOracle.Data memory d = oracle.getData(1);
        assertEq(d.score, 92);
        assertTrue(d.verified);
        assertEq(d.rate, 800); // Premium
    }

    function test_MaxLoan_Premium() public view {
        uint256 max = oracle.calcMaxLoan(92, 18_400e6);
        // 18400 * 12 * 50% = 110,400
        assertEq(max, 110_400e6);
    }

    function test_MaxLoan_Standard() public view {
        uint256 max = oracle.calcMaxLoan(80, 10_000e6);
        // 10000 * 12 * 40% = 48,000
        assertEq(max, 48_000e6);
    }

    function test_MaxLoan_Basic() public view {
        uint256 max = oracle.calcMaxLoan(65, 5_000e6);
        // 5000 * 12 * 30% = 18,000
        assertEq(max, 18_000e6);
    }

    function test_Ineligible() public {
        vm.prank(deployer);
        nft.mint(creator1, "UCabc123", "TechVault", 100);

        vm.prank(deployer);
        oracle.updateScore(1, 50, 1_000e6);

        assertFalse(oracle.isEligible(1, 500e6));
    }

    function test_Eligibility_AmountTooHigh() public {
        vm.prank(deployer);
        nft.mint(creator1, "UCabc123", "TechVault", 2_400_000);

        vm.prank(deployer);
        oracle.updateScore(1, 85, 10_000e6);

        // max = 10000 * 12 * 40% = 48,000
        assertTrue(oracle.isEligible(1, 48_000e6));
        assertFalse(oracle.isEligible(1, 48_001e6));
    }

    function test_RateTiers() public view {
        assertEq(oracle.calcRate(95), 800);
        assertEq(oracle.calcRate(80), 1050);
        assertEq(oracle.calcRate(65), 1300);
        assertEq(oracle.calcRate(50), 0);
    }

    // ──── LendingPool ────

    function test_PoolDeposit() public view {
        assertEq(pool.lenderBalance(lender1, 0), 500_000e6);
        assertEq(pool.totalTVL(), 500_000e6);
    }

    function test_PoolWithdraw() public {
        vm.prank(lender1);
        pool.withdraw(0, 100_000e6);
        assertEq(pool.lenderBalance(lender1, 0), 400_000e6);
    }

    // ──── SSTK Token ────

    function test_SSTK_InitialSupply() public view {
        assertEq(sstk.totalSupply(), 30_000_000e18);
        assertEq(sstk.balanceOf(deployer), 30_000_000e18);
    }

    function test_SSTK_MintCap() public {
        vm.prank(deployer);
        vm.expectRevert(bytes("cap"));
        sstk.mint(deployer, 80_000_000e18);
    }

    function test_SSTK_Transfer() public {
        vm.prank(deployer);
        require(sstk.transfer(creator1, 1_000e18), "transfer failed");
        assertEq(sstk.balanceOf(creator1), 1_000e18);
    }

    function test_SSTK_Burn() public {
        vm.prank(deployer);
        sstk.burn(1_000e18);
        assertEq(sstk.totalSupply(), 30_000_000e18 - 1_000e18);
    }
}
