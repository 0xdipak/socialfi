// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title CreatorScoreOracle
/// @notice Stores creator credit scores. Updated by authorized backend or Chainlink Functions.
///
///   Score 90-100 → Premium:   8.00% APR, 50% LTV
///   Score 75-89  → Standard: 10.50% APR, 40% LTV
///   Score 60-74  → Basic:    13.00% APR, 30% LTV
///   Score <60    → Ineligible
contract CreatorScoreOracle {
    uint256 public constant PREMIUM_RATE  = 800;
    uint256 public constant STANDARD_RATE = 1050;
    uint256 public constant BASIC_RATE    = 1300;
    uint256 public constant PREMIUM_LTV   = 5000;
    uint256 public constant STANDARD_LTV  = 4000;
    uint256 public constant BASIC_LTV     = 3000;
    uint256 public constant MIN_SCORE     = 60;
    uint256 public constant STALE_PERIOD  = 30 days;

    address public owner;
    address public updater;
    address public vault;

    struct Data {
        uint256 score;
        uint256 monthlyRevenue;  // USD 6 decimals
        uint256 maxLoan;
        uint256 rate;            // APR bps
        uint256 updatedAt;
        bool    verified;
    }

    mapping(uint256 => Data) internal _data;

    event ScoreUpdated(uint256 indexed tokenId, uint256 score, uint256 revenue, uint256 maxLoan);
    event UpdaterChanged(address indexed newUpdater);

    modifier onlyOwner()   { require(msg.sender == owner, "!owner"); _; }
    modifier onlyUpdater() { require(msg.sender == updater || msg.sender == owner, "!updater"); _; }

    constructor(address _updater) {
        owner   = msg.sender;
        updater = _updater;
    }

    function setUpdater(address u) external onlyOwner { updater = u; emit UpdaterChanged(u); }
    function setVault(address v)   external onlyOwner { vault = v; }
    function transferOwnership(address o) external onlyOwner { require(o != address(0)); owner = o; }

    function updateScore(uint256 tokenId, uint256 score, uint256 monthlyRevenue) external onlyUpdater {
        require(score <= 100, ">100");
        require(monthlyRevenue > 0, "0 rev");

        uint256 rate    = _calcRate(score);
        uint256 maxLoan = _calcMaxLoan(score, monthlyRevenue);

        _data[tokenId] = Data(score, monthlyRevenue, maxLoan, rate, block.timestamp, score >= MIN_SCORE);
        emit ScoreUpdated(tokenId, score, monthlyRevenue, maxLoan);
    }

    function batchUpdate(
        uint256[] calldata ids, uint256[] calldata scores, uint256[] calldata revenues
    ) external onlyUpdater {
        uint256 len = ids.length;
        require(len == scores.length && len == revenues.length, "len");
        for (uint256 i; i < len; ++i) {
            uint256 rate    = _calcRate(scores[i]);
            uint256 maxLoan = _calcMaxLoan(scores[i], revenues[i]);
            _data[ids[i]] = Data(scores[i], revenues[i], maxLoan, rate, block.timestamp, scores[i] >= MIN_SCORE);
            emit ScoreUpdated(ids[i], scores[i], revenues[i], maxLoan);
        }
    }

    function getData(uint256 id) external view returns (Data memory) { return _data[id]; }

    function isEligible(uint256 id, uint256 amount) external view returns (bool) {
        Data memory d = _data[id];
        if (!d.verified) return false;
        if (block.timestamp - d.updatedAt > STALE_PERIOD) return false;
        if (amount > d.maxLoan) return false;
        return true;
    }

    function calcRate(uint256 score) external pure returns (uint256) { return _calcRate(score); }
    function calcMaxLoan(uint256 score, uint256 monthly) external pure returns (uint256) { return _calcMaxLoan(score, monthly); }

    function _calcRate(uint256 s) internal pure returns (uint256) {
        if (s >= 90) return PREMIUM_RATE;
        if (s >= 75) return STANDARD_RATE;
        if (s >= 60) return BASIC_RATE;
        return 0;
    }

    function _calcMaxLoan(uint256 s, uint256 monthly) internal pure returns (uint256) {
        uint256 annual = monthly * 12;
        uint256 ltv;
        if      (s >= 90) ltv = PREMIUM_LTV;
        else if (s >= 75) ltv = STANDARD_LTV;
        else if (s >= 60) ltv = BASIC_LTV;
        else return 0;
        return (annual * ltv) / 10_000;
    }
}
