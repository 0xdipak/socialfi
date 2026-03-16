// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "./interfaces/IERC20.sol";
import "./libraries/LoanMath.sol";
import "./CreatorNFT.sol";
import "./CreatorScoreOracle.sol";

/// @title SocialStakeVault
/// @notice Core lending vault. createLoan → repay (×n) → repaid | default → liquidate
contract SocialStakeVault {
    using LoanMath for uint256;

    enum Status { Active, Repaid, Defaulted, Liquidated }

    struct Loan {
        uint256 id;
        address borrower;
        uint256 tokenId;
        uint256 principal;       // USDC 6-dec
        uint256 rate;            // APR bps
        uint256 termMonths;
        uint256 totalRepaid;
        uint256 monthlyPayment;
        uint256 startTime;
        uint256 lastPaymentTime;
        Status  status;
    }

    address public owner;
    IERC20  public usdc;
    CreatorNFT         public nft;
    CreatorScoreOracle public oracle;
    address public lendingPool;
    address public treasury;

    uint256 public nextLoanId       = 1;
    uint256 public originFeeBps     = 150;   // 1.50%
    uint256 public liquidPenaltyBps = 500;   // 5%
    uint256 public defaultDays      = 90;

    mapping(uint256 => Loan)      public loans;
    mapping(address => uint256[]) public borrowerLoans;
    mapping(uint256 => uint256)   public nftActiveLoan;

    uint256 public totalLoansIssued;
    uint256 public totalValueLocked;
    uint256 public totalRepaidGlobal;
    uint256 public activeLoansCount;

    event LoanCreated(uint256 indexed id, address indexed borrower, uint256 tokenId, uint256 principal, uint256 rate, uint256 term);
    event Repayment(uint256 indexed id, address indexed payer, uint256 amount, uint256 totalRepaid);
    event LoanRepaid(uint256 indexed id);
    event LoanDefaulted(uint256 indexed id);
    event LoanLiquidated(uint256 indexed id, uint256 penalty);

    modifier onlyOwner() { require(msg.sender == owner, "!owner"); _; }

    constructor(address _usdc, address _nft, address _oracle, address _treasury) {
        owner    = msg.sender;
        usdc     = IERC20(_usdc);
        nft      = CreatorNFT(_nft);
        oracle   = CreatorScoreOracle(_oracle);
        treasury = _treasury;
    }

    function setLendingPool(address p) external onlyOwner { lendingPool = p; }
    function setTreasury(address t)    external onlyOwner { treasury = t; }
    function transferOwnership(address o) external onlyOwner { require(o != address(0)); owner = o; }

    /// @param tokenId   CreatorNFT collateral
    /// @param principal USDC amount (6 decimals)
    /// @param term      3 | 6 | 9 | 12 months
    function createLoan(uint256 tokenId, uint256 principal, uint256 term) external returns (uint256 loanId) {
        require(principal > 0, "0 amt");
        require(term == 3 || term == 6 || term == 9 || term == 12, "bad term");
        require(nft.ownerOf(tokenId) == msg.sender, "!nft owner");
        require(nftActiveLoan[tokenId] == 0, "nft in use");
        require(oracle.isEligible(tokenId, principal), "!eligible");

        CreatorScoreOracle.Data memory d = oracle.getData(tokenId);
        uint256 monthly = LoanMath.monthlyPayment(principal, d.rate, term);
        uint256 fee     = LoanMath.originFee(principal, originFeeBps);

        loanId = nextLoanId++;
        loans[loanId] = Loan(loanId, msg.sender, tokenId, principal, d.rate, term, 0, monthly, block.timestamp, block.timestamp, Status.Active);

        borrowerLoans[msg.sender].push(loanId);
        nftActiveLoan[tokenId] = loanId;
        nft.lock(tokenId);

        totalLoansIssued++;
        totalValueLocked += principal;
        activeLoansCount++;

        require(usdc.transferFrom(lendingPool, msg.sender, principal - fee), "transfer failed");
        require(usdc.transferFrom(lendingPool, treasury, fee), "fee transfer failed");

        emit LoanCreated(loanId, msg.sender, tokenId, principal, d.rate, term);
    }

    function repay(uint256 loanId, uint256 amount) external {
        Loan storage l = loans[loanId];
        require(l.status == Status.Active, "!active");
        require(amount > 0, "0 amt");

        uint256 owed = LoanMath.totalOwed(l.principal, l.rate, l.termMonths);
        uint256 remaining = owed - l.totalRepaid;

        if (amount >= remaining) {
            amount = remaining;
            l.totalRepaid = owed;
            l.status = Status.Repaid;
            activeLoansCount--;
            nft.unlock(l.tokenId);
            nftActiveLoan[l.tokenId] = 0;
            emit LoanRepaid(loanId);
        } else {
            l.totalRepaid += amount;
        }

        l.lastPaymentTime = block.timestamp;
        totalRepaidGlobal += amount;
        require(usdc.transferFrom(msg.sender, lendingPool, amount), "transfer failed");
        emit Repayment(loanId, msg.sender, amount, l.totalRepaid);
    }

    function markDefault(uint256 loanId) external onlyOwner {
        Loan storage l = loans[loanId];
        require(l.status == Status.Active, "!active");
        require(block.timestamp - l.lastPaymentTime >= defaultDays * 1 days, "too early");
        l.status = Status.Defaulted;
        activeLoansCount--;
        emit LoanDefaulted(loanId);
    }

    function liquidate(uint256 loanId) external onlyOwner {
        Loan storage l = loans[loanId];
        require(l.status == Status.Defaulted, "!defaulted");
        uint256 owed    = LoanMath.totalOwed(l.principal, l.rate, l.termMonths);
        uint256 penalty = LoanMath.liquidationPenalty(owed - l.totalRepaid, liquidPenaltyBps);
        l.status = Status.Liquidated;
        nft.unlock(l.tokenId);
        nftActiveLoan[l.tokenId] = 0;
        emit LoanLiquidated(loanId, penalty);
    }

    function getLoan(uint256 id) external view returns (Loan memory) { return loans[id]; }

    function protocolStats() external view returns (uint256, uint256, uint256, uint256) {
        return (totalLoansIssued, totalValueLocked, totalRepaidGlobal, activeLoansCount);
    }

    function activeLoansByBorrower(address b) external view returns (uint256[] memory out) {
        uint256[] memory all = borrowerLoans[b];
        uint256 count;
        for (uint256 i; i < all.length; ++i) if (loans[all[i]].status == Status.Active) count++;
        out = new uint256[](count);
        uint256 idx;
        for (uint256 i; i < all.length; ++i) if (loans[all[i]].status == Status.Active) out[idx++] = all[i];
    }
}
