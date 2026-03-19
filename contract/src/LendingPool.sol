// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "./interfaces/IERC20.sol";
import "./libraries/LoanMath.sol";

/// @title LendingPool
/// @notice Three pools: Stable (7.2% APY), Growth (11.8%), Alpha (16.5%).
///         Lenders deposit USDC, earn yield from loan interest.
contract LendingPool {
    using LoanMath for uint256;

    enum Tier { Stable, Growth, Alpha }

    struct Pool {
        string  name;
        uint256 totalDeposits;
        uint256 totalBorrowed;
        uint256 apyBps;
        Tier    tier;
    }

    struct Position {
        uint256 deposited;
        uint256 pendingYield;
        uint256 lastClaimTime;
    }

    address public owner;
    IERC20  public usdc;
    address public vault;

    uint256 public constant NUM_POOLS = 3;
    Pool[3] public pools;
    mapping(uint256 => mapping(address => Position)) public positions;

    event Deposited(address indexed lender, uint256 indexed poolId, uint256 amount);
    event Withdrawn(address indexed lender, uint256 indexed poolId, uint256 amount);
    event YieldClaimed(address indexed lender, uint256 indexed poolId, uint256 amount);

    modifier onlyOwner()          { require(msg.sender == owner, "!owner"); _; }
    modifier onlyVault()          { require(msg.sender == vault || msg.sender == owner, "!vault"); _; }
    modifier validPool(uint256 p) { require(p < NUM_POOLS, "bad pool"); _; }

    constructor(address _usdc) {
        owner = msg.sender;
        usdc  = IERC20(_usdc);
        pools[0] = Pool("Stable Pool", 0, 0,  720, Tier.Stable);
        pools[1] = Pool("Growth Pool", 0, 0, 1180, Tier.Growth);
        pools[2] = Pool("Alpha Pool",  0, 0, 1650, Tier.Alpha);
    }

    function setVault(address v) external onlyOwner { vault = v; }

    /// @notice Give vault unlimited USDC approval so it can pull funds for loans
    function approveVault() external onlyOwner {
        require(vault != address(0), "no vault");
        usdc.approve(vault, type(uint256).max);
    }

    function deposit(uint256 poolId, uint256 amount) external validPool(poolId) {
        require(amount > 0, "0 amt");
        Position storage pos = positions[poolId][msg.sender];
        if (pos.deposited > 0) {
            pos.pendingYield += _pending(poolId, msg.sender);
        }
        pos.deposited    += amount;
        pos.lastClaimTime = block.timestamp;
        pools[poolId].totalDeposits += amount;
        require(usdc.transferFrom(msg.sender, address(this), amount), "transfer failed");
        emit Deposited(msg.sender, poolId, amount);
    }

    function withdraw(uint256 poolId, uint256 amount) external validPool(poolId) {
        Position storage pos = positions[poolId][msg.sender];
        require(pos.deposited >= amount, "insuf");
        require(pools[poolId].totalDeposits - pools[poolId].totalBorrowed >= amount, "low liq");
        pos.pendingYield += _pending(poolId, msg.sender);
        pos.lastClaimTime = block.timestamp;
        pos.deposited    -= amount;
        pools[poolId].totalDeposits -= amount;
        require(usdc.transfer(msg.sender, amount), "transfer failed");
        emit Withdrawn(msg.sender, poolId, amount);
    }

    function claimYield(uint256 poolId) external validPool(poolId) {
        Position storage pos = positions[poolId][msg.sender];
        uint256 total = pos.pendingYield + _pending(poolId, msg.sender);
        require(total > 0, "no yield");
        pos.pendingYield  = 0;
        pos.lastClaimTime = block.timestamp;
        require(usdc.transfer(msg.sender, total), "transfer failed");
        emit YieldClaimed(msg.sender, poolId, total);
    }

    function borrow(uint256 poolId, uint256 amount) external onlyVault validPool(poolId) {
        require(pools[poolId].totalDeposits - pools[poolId].totalBorrowed >= amount, "low liq");
        pools[poolId].totalBorrowed += amount;
        usdc.approve(vault, amount);
    }

    function repayToPool(uint256 poolId, uint256 amount) external onlyVault validPool(poolId) {
        uint256 b = pools[poolId].totalBorrowed;
        pools[poolId].totalBorrowed = amount > b ? 0 : b - amount;
    }

    // ─── View ──────────────────────────────

    function getPool(uint256 id) external view validPool(id) returns (Pool memory) { return pools[id]; }
    function lenderBalance(address a, uint256 id) external view returns (uint256) { return positions[id][a].deposited; }
    function pendingYield(address a, uint256 id) external view returns (uint256) { return positions[id][a].pendingYield + _pending(id, a); }
    function totalTVL() external view returns (uint256) { return pools[0].totalDeposits + pools[1].totalDeposits + pools[2].totalDeposits; }
    function utilization(uint256 id) external view validPool(id) returns (uint256) {
        if (pools[id].totalDeposits == 0) return 0;
        return (pools[id].totalBorrowed * 10_000) / pools[id].totalDeposits;
    }

    function _pending(uint256 poolId, address lender) internal view returns (uint256) {
        Position memory p = positions[poolId][lender];
        if (p.deposited == 0) return 0;
        return LoanMath.yieldAccrued(p.deposited, pools[poolId].apyBps, block.timestamp - p.lastClaimTime);
    }
}
