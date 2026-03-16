/**
 * Revenue Poller — Background jobs
 *
 * Jobs:
 *   1. daily-poll     (3am UTC)  — refresh YouTube data for all creators, recalc scores, update oracle
 *   2. payment-check  (hourly)   — flag missed loan payments, auto-default if 90 days overdue
 *
 * Uses BullMQ if REDIS_URL is set, otherwise falls back to setInterval.
 */

import { PrismaClient } from "@prisma/client";
import { config } from "../config";

const prisma = new PrismaClient();

async function getServices() {
  const { YouTubeService } = await import("../services/youtube.service");
  const { CreditEngine } = await import("../services/credit.service");
  let chain: any = null;
  try {
    const { BlockchainService } = await import("../services/blockchain.service");
    if (config.chain.privateKey) chain = new BlockchainService();
  } catch {}
  return { YouTubeService, CreditEngine, chain };
}

// ═══════════════════════════════════════════════════════════
// Job 1: Poll all creators — refresh YouTube data + scores
// ═══════════════════════════════════════════════════════════

async function pollAllCreators() {
  console.log("[poller] Starting daily creator poll...");
  const { YouTubeService, CreditEngine, chain } = await getServices();

  const creators = await prisma.creator.findMany({
    where: { ytAccessToken: { not: null } },
  });

  console.log(`[poller] Found ${creators.length} creators to poll`);
  let updated = 0;
  let failed = 0;

  for (const creator of creators) {
    try {
      if (!creator.ytAccessToken) continue;

      const metrics = await YouTubeService.fullMetrics(creator.ytAccessToken);
      const scoreResult = CreditEngine.score(metrics);

      for (const rev of (metrics.revenue || [])) {
        const monthDate = new Date(`${rev.month}-01`);
        await prisma.revenueSnapshot.upsert({
          where: { creatorId_month: { creatorId: creator.id, month: monthDate } },
          update: { revenue: rev.revenue, views: BigInt(rev.views), cpm: rev.cpm },
          create: { creatorId: creator.id, month: monthDate, revenue: rev.revenue, views: BigInt(rev.views), cpm: rev.cpm },
        }).catch(() => {});
      }

      const breakdown = { ...scoreResult, avgMonthlyRevenue: metrics.avgMonthlyRevenue };
      await prisma.creator.update({
        where: { id: creator.id },
        data: {
          creatorScore: scoreResult.totalScore,
          scoreBreakdown: breakdown,
          maxLoanAmount: scoreResult.maxLoan,
          interestRate: scoreResult.rate,
          isVerified: scoreResult.totalScore >= 60,
          subscriberCount: metrics.channel?.subscribers || creator.subscriberCount,
          videoCount: metrics.channel?.videoCount || creator.videoCount,
          lastScoredAt: new Date(),
        },
      });

      if (chain && creator.nftTokenId) {
        try {
          await chain.updateScore(creator.nftTokenId, scoreResult.totalScore, scoreResult.maxLoan / 6);
        } catch (e: any) {
          console.warn(`[poller] Oracle update failed for ${creator.channelName}:`, e.message);
        }
      }

      updated++;
      console.log(`[poller] ✓ ${creator.channelName} — score: ${scoreResult.totalScore}`);
    } catch (e: any) {
      failed++;
      console.warn(`[poller] ✗ ${creator.channelName} — ${e.message}`);
    }
  }

  console.log(`[poller] Done: ${updated} updated, ${failed} failed`);
}

// ═══════════════════════════════════════════════════════════
// Job 2: Check missed payments + auto-default
// ═══════════════════════════════════════════════════════════

async function checkMissedPayments() {
  console.log("[payments] Checking for missed payments...");

  const activeLoans = await prisma.loan.findMany({
    where: { status: "ACTIVE" },
  });

  const now = Date.now();
  let flagged = 0;
  let defaulted = 0;

  for (const loan of activeLoans) {
    const lastPayment = loan.lastPaymentAt?.getTime() || loan.startDate?.getTime() || loan.createdAt.getTime();
    const daysSincePayment = (now - lastPayment) / (1000 * 60 * 60 * 24);

    if (daysSincePayment > 90) {
      await prisma.loan.update({
        where: { id: loan.id },
        data: { status: "DEFAULTED" },
      });
      defaulted++;
      console.log(`[payments] DEFAULTED loan ${loan.id.slice(0, 8)} — ${Math.floor(daysSincePayment)} days overdue`);
    } else if (daysSincePayment > 30) {
      flagged++;
      console.log(`[payments] OVERDUE loan ${loan.id.slice(0, 8)} — ${Math.floor(daysSincePayment)} days`);
    }
  }

  const overdueLoans = await prisma.loan.findMany({
    where: {
      status: "ACTIVE",
      dueDate: { lt: new Date() },
    },
  });

  for (const loan of overdueLoans) {
    const daysOverdue = (now - (loan.dueDate?.getTime() || now)) / (1000 * 60 * 60 * 24);
    if (daysOverdue > 30) {
      await prisma.loan.update({
        where: { id: loan.id },
        data: { status: "DEFAULTED" },
      });
      defaulted++;
    }
  }

  console.log(`[payments] Done: ${flagged} flagged, ${defaulted} defaulted`);
}

// ═══════════════════════════════════════════════════════════
// Setup
// ═══════════════════════════════════════════════════════════

export function setupJobs() {
  if (process.env.REDIS_URL) {
    tryBullMQ().catch((e) => {
      console.log("[jobs] Redis failed:", e.message, "— using setInterval fallback");
      startIntervalJobs();
    });
  } else {
    console.log("[jobs] No REDIS_URL — using setInterval fallback");
    startIntervalJobs();
  }
}

function startIntervalJobs() {
  // Poll every 24 hours
  setInterval(() => {
    pollAllCreators().catch((e) => console.error("[poller] Error:", e.message));
  }, 24 * 60 * 60 * 1000);

  // Check payments every hour
  setInterval(() => {
    checkMissedPayments().catch((e) => console.error("[payments] Error:", e.message));
  }, 60 * 60 * 1000);

  console.log("[jobs] Scheduled: poll every 24h, payments every 1h");
}

async function tryBullMQ() {
  const { Queue, Worker } = await import("bullmq");

  const redisUrl = new URL(process.env.REDIS_URL!);
  const connection = {
    host: redisUrl.hostname || "localhost",
    port: parseInt(redisUrl.port || "6379"),
    password: redisUrl.password || undefined,
    maxRetriesPerRequest: null as any,
  };

  const queue = new Queue("socialfi-jobs", { connection });

  await queue.add("healthcheck", {}, { removeOnComplete: true });
  console.log("[jobs] Redis connected via BullMQ");

  await queue.add("daily-poll", {}, {
    repeat: { pattern: "0 3 * * *" },
    removeOnComplete: 10,
    removeOnFail: 50,
  });

  await queue.add("payment-check", {}, {
    repeat: { pattern: "0 * * * *" },
    removeOnComplete: 10,
    removeOnFail: 50,
  });

  new Worker("socialfi-jobs", async (job) => {
    if (job.name === "healthcheck") return;
    console.log(`[jobs] Processing: ${job.name}`);
    if (job.name === "daily-poll") await pollAllCreators();
    if (job.name === "payment-check") await checkMissedPayments();
  }, {
    connection,
    concurrency: 1,
  });

  console.log("[jobs] BullMQ scheduled: daily-poll (3am UTC), payment-check (hourly)");
}

export { pollAllCreators, checkMissedPayments };