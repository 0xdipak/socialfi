// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title LoanMath
/// @notice Pure math helpers for interest, payments, fees
library LoanMath {
    uint256 internal constant BPS = 10_000;
    uint256 internal constant YEAR = 365 days;

    /// @notice total owed = principal + simple interest
    function totalOwed(uint256 principal, uint256 rateBps, uint256 months) internal pure returns (uint256) {
        return principal + (principal * rateBps * months) / (BPS * 12);
    }

    /// @notice monthly payment (ceiling division)
    function monthlyPayment(uint256 principal, uint256 rateBps, uint256 months) internal pure returns (uint256) {
        uint256 total = totalOwed(principal, rateBps, months);
        return (total + months - 1) / months;
    }

    /// @notice origination fee at disbursement
    function originFee(uint256 principal, uint256 feeBps) internal pure returns (uint256) {
        return (principal * feeBps) / BPS;
    }

    /// @notice liquidation penalty on remaining balance
    function liquidationPenalty(uint256 remaining, uint256 penaltyBps) internal pure returns (uint256) {
        return (remaining * penaltyBps) / BPS;
    }

    /// @notice yield accrual for lenders: deposit * apy * elapsed / year
    function yieldAccrued(uint256 deposit, uint256 apyBps, uint256 elapsed) internal pure returns (uint256) {
        return (deposit * apyBps * elapsed) / (BPS * YEAR);
    }
}
