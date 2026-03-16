import type { CreatorMetrics } from "./youtube.service";

/**
 * Creator Score (0-100), 5 weighted factors:
 *   Revenue Stability   30 pts
 *   Revenue Growth      20 pts
 *   Channel Strength    20 pts
 *   Niche CPM Quality   15 pts
 *   Data Longevity      15 pts
 *
 * Tiers (mirrors CreatorScoreOracle.sol):
 *   90-100 → Premium    8.00% APR  50% LTV
 *   75-89  → Standard  10.50% APR  40% LTV
 *   60-74  → Basic     13.00% APR  30% LTV
 *   <60    → Ineligible
 */

export interface ScoreResult {
  revenueStability: number;
  revenueGrowth: number;
  channelStrength: number;
  nicheCPM: number;
  dataLongevity: number;
  totalScore: number;
  tier: "premium" | "standard" | "basic" | "ineligible";
  maxLoan: number;
  rate: number;
}

const TIERS = {
  premium:  { min: 90, rate: 800,  ltv: 0.50 },
  standard: { min: 75, rate: 1050, ltv: 0.40 },
  basic:    { min: 60, rate: 1300, ltv: 0.30 },
} as const;

export class CreditEngine {
  static score(m: CreatorMetrics): ScoreResult {
    const s1 = Math.round((m.stability / 100) * 30);

    let s2 = 0;
    if      (m.growthRate >= 50)  s2 = 20;
    else if (m.growthRate >= 25)  s2 = 17;
    else if (m.growthRate >= 10)  s2 = 14;
    else if (m.growthRate >= 0)   s2 = 10;
    else if (m.growthRate >= -10) s2 = 6;
    else if (m.growthRate >= -25) s2 = 3;

    const subs  = m.channel.subscribers;
    const views = m.channel.totalViews;
    const subPt  = subs >= 1e6 ? 10 : subs >= 500e3 ? 8 : subs >= 100e3 ? 6 : subs >= 50e3 ? 4 : subs >= 10e3 ? 2 : 1;
    const viewPt = views >= 100e6 ? 10 : views >= 50e6 ? 8 : views >= 10e6 ? 6 : views >= 1e6 ? 4 : 2;
    const s3 = subPt + viewPt;

    const avgCPM = m.revenue.length ? m.revenue.reduce((s, r) => s + r.cpm, 0) / m.revenue.length : 0;
    const s4 = avgCPM >= 20 ? 15 : avgCPM >= 12 ? 12 : avgCPM >= 7 ? 9 : avgCPM >= 3 ? 5 : 2;

    const months = m.revenue.length;
    const s5 = months >= 24 ? 15 : months >= 12 ? 12 : months >= 6 ? 8 : months >= 3 ? 4 : 1;

    const total = Math.min(100, s1 + s2 + s3 + s4 + s5);
    const tier  = total >= 90 ? "premium" : total >= 75 ? "standard" : total >= 60 ? "basic" : "ineligible";
    const cfg   = TIERS[tier as keyof typeof TIERS];
    const annual = m.avgMonthlyRevenue * 12;

    return {
      revenueStability: s1,
      revenueGrowth: s2,
      channelStrength: s3,
      nicheCPM: s4,
      dataLongevity: s5,
      totalScore: total,
      tier,
      maxLoan: cfg ? Math.round(annual * cfg.ltv) : 0,
      rate: cfg?.rate ?? 0,
    };
  }
}
