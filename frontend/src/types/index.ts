export interface Creator {
  channelId: string; channelName: string; subscribers: number;
  creatorScore: number; maxLoanAmount: number; interestRate: number;
  isVerified: boolean; nftTokenId?: number;
}

export interface ScoreBreakdown {
  revenueStability: number; revenueGrowth: number; channelStrength: number;
  nicheCPM: number; dataLongevity: number; totalScore: number;
  tier: "premium" | "standard" | "basic" | "ineligible";
}

export type LoanStatus = "PENDING" | "ACTIVE" | "REPAID" | "DEFAULTED" | "LIQUIDATED";

export interface Loan {
  id: string; principal: number; interestRate: number; termMonths: number;
  monthlyPayment: number; totalOwed: number; totalRepaid: number;
  status: LoanStatus; startDate?: string;
}

export interface Pool {
  id: number; name: string; totalDeposits: number; totalBorrowed: number;
  baseAPY: number; utilization: number; tier: "Stable" | "Growth" | "Alpha";
}
