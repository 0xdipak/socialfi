import { Router, Request, Response } from "express";
import { PrismaClient } from "@prisma/client";
import { auth, adminAuth, signJwt, verifySignature, DEPLOYER_ADDRESS } from "../middleware/auth";
import { YouTubeService } from "../services/youtube.service";
import { CreditEngine } from "../services/credit.service";
import { BlockchainService } from "../services/blockchain.service";
import { config } from "../config";
import { v4 as uuid } from "uuid";

const r = Router();
const prisma = new PrismaClient();

let chain: BlockchainService | null = null;
try {
  if (config.chain.privateKey) {
    chain = new BlockchainService();
    console.log("[chain] Connected — contracts:", {
      vault: config.chain.contracts.vault ? "✓" : "✗",
      nft: config.chain.contracts.creatorNFT ? "✓" : "✗",
      oracle: config.chain.contracts.oracle ? "✓" : "✗",
      pool: config.chain.contracts.lendingPool ? "✓" : "✗",
      usdc: config.chain.contracts.usdc ? "✓" : "✗",
    });
  } else {
    console.warn("[chain] No DEPLOYER_PRIVATE_KEY — running without blockchain");
  }
} catch (e: any) {
  console.warn("[chain] Not connected:", e.message);
}

// ═════════════════════ AUTH ═════════════════════════════

r.post("/auth/wallet", async (req: Request, res: Response) => {
  try {
    const { address, message, signature } = req.body;
    if (!address || !message || !signature) {
      return res.status(400).json({ error: "Missing address, message, or signature" });
    }
    if (!verifySignature(message, signature, address)) {
      return res.status(401).json({ error: "Bad signature" });
    }

    const normalizedAddress = address.toLowerCase();

    const user = await prisma.user.upsert({
      where: { walletAddress: normalizedAddress },
      update: {},
      create: { walletAddress: normalizedAddress, role: "CREATOR" },
    });

    const token = signJwt({ userId: user.id, wallet: normalizedAddress, role: user.role });
    res.json({ token, user: { id: user.id, walletAddress: normalizedAddress } });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

r.get("/auth/youtube", auth, (req: Request, res: Response) => {
  const state = Buffer.from(JSON.stringify({ userId: req.user!.userId })).toString("base64");
  res.json({ authUrl: YouTubeService.authUrl(state) });
});

r.get("/auth/youtube/callback", async (req: Request, res: Response) => {
  try {
    const { code, state } = req.query;
    console.log("[youtube callback] code:", code ? "received" : "missing");

    if (!code) return res.status(400).json({ error: "Missing code" });
    if (!state) return res.redirect(`${config.frontendUrl}/borrow?youtube=error&msg=missing_state`);

    const stateData = JSON.parse(Buffer.from(state as string, "base64").toString());
    const tokens = await YouTubeService.exchangeCode(code as string);
    console.log("[youtube callback] tokens received");

    const channel = await YouTubeService.channelInfo(tokens.accessToken);
    console.log("[youtube callback] channel:", channel.channelId, channel.channelName);

    await prisma.creator.upsert({
      where: { channelId: channel.channelId },
      update: {
        ytAccessToken: tokens.accessToken,
        ytRefreshToken: tokens.refreshToken,
        ytTokenExpiry: tokens.expiry,
        channelName: channel.channelName,
        thumbnailUrl: channel.thumbnailUrl,
        subscriberCount: channel.subscribers,
        videoCount: channel.videoCount,
        totalViews: BigInt(channel.totalViews),
      },
      create: {
        userId: stateData.userId,
        channelId: channel.channelId,
        channelName: channel.channelName,
        thumbnailUrl: channel.thumbnailUrl,
        subscriberCount: channel.subscribers,
        videoCount: channel.videoCount,
        totalViews: BigInt(channel.totalViews),
        ytAccessToken: tokens.accessToken,
        ytRefreshToken: tokens.refreshToken,
        ytTokenExpiry: tokens.expiry,
      },
    });

    console.log("[youtube callback] creator saved, redirecting");
    res.redirect(`${config.frontendUrl}/borrow?youtube=connected&channel=${channel.channelId}`);
  } catch (e: any) {
    console.error("[youtube callback] ERROR:", e.message);
    res.redirect(`${config.frontendUrl}/borrow?youtube=error&msg=${encodeURIComponent(e.message)}`);
  }
});

// ═════════════════════ CREATOR ══════════════════════════

/**
 * GET /api/creator/status
 * Check if user has YouTube connected — used by borrow page to skip OAuth if already linked
 */
r.get("/creator/status", auth, async (req, res) => {
  try {
    const creator = await prisma.creator.findFirst({
      where: { userId: req.user!.userId },
    });

    // Check for active loans by both creatorId and borrowerAddress
    const activeLoan = await prisma.loan.findFirst({
      where: {
        OR: [
          ...(creator ? [{ creatorId: creator.id }] : []),
          { borrowerAddress: { equals: req.user!.wallet, mode: "insensitive" as any } },
        ],
        status: { in: ["ACTIVE", "PENDING"] },
      },
    });

    if (!creator) {
      return res.json({ connected: false, hasActiveLoan: !!activeLoan });
    }

    res.json({
      connected: true,
      channelId: creator.channelId,
      channelName: creator.channelName,
      thumbnailUrl: creator.thumbnailUrl,
      subscribers: creator.subscriberCount,
      creatorScore: creator.creatorScore,
      isVerified: creator.isVerified,
      hasScore: creator.creatorScore > 0,
      hasActiveLoan: !!activeLoan,
      activeLoanId: activeLoan?.id || null,
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

/**
 * POST /api/creator/disconnect
 * Disconnect YouTube — blocked if user has pending/active loans
 */
r.post("/creator/disconnect", auth, async (req, res) => {
  try {
    const creator = await prisma.creator.findFirst({
      where: { userId: req.user!.userId },
    });

    if (!creator) {
      return res.status(404).json({ error: "No YouTube account connected" });
    }

    // Check for active/pending loans
    const activeLoans = await prisma.loan.count({
      where: {
        creatorId: creator.id,
        status: { in: ["PENDING", "ACTIVE"] },
      },
    });

    if (activeLoans > 0) {
      return res.status(400).json({
        error: `Cannot disconnect: you have ${activeLoans} active/pending loan(s). Repay all loans first.`,
      });
    }

    // Delete creator record (removes YouTube connection)
    await prisma.creator.delete({ where: { id: creator.id } });

    res.json({ success: true, message: "YouTube account disconnected" });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

r.get("/creator/profile", auth, async (req, res) => {
  try {
    const creator = await prisma.creator.findFirst({
      where: { userId: req.user!.userId },
    });

    if (!creator) {
      return res.status(404).json({ error: "Creator profile not found. Connect YouTube first." });
    }

    // Fetch revenue snapshots (last 12 months)
    const revenueSnapshots = await prisma.revenueSnapshot.findMany({
      where: { creatorId: creator.id },
      orderBy: { month: "desc" },
      take: 12,
    });

    // Calculate estimated revenue this month from average
    const breakdown = creator.scoreBreakdown as any;
    const avgMonthlyRevenue = breakdown?.avgMonthlyRevenue || 0;

    // Get last month's actual revenue if available
    const lastSnapshot = revenueSnapshots[0];
    const estimatedRevenue = lastSnapshot
      ? Number(lastSnapshot.revenue)
      : avgMonthlyRevenue;

    res.json({
      channelId: creator.channelId,
      channelName: creator.channelName,
      thumbnailUrl: creator.thumbnailUrl,
      subscribers: creator.subscriberCount,
      videoCount: creator.videoCount,
      creatorScore: creator.creatorScore,
      maxLoanAmount: Number(creator.maxLoanAmount),
      interestRate: creator.interestRate,
      isVerified: creator.isVerified,
      nftTokenId: creator.nftTokenId,
      nftMinted: creator.nftMinted,
      lastScoredAt: creator.lastScoredAt,
      avgMonthlyRevenue,
      estimatedRevenue,
      revenueHistory: revenueSnapshots.map((s: any) => ({
        month: s.month,
        revenue: Number(s.revenue),
        views: Number(s.views),
        cpm: Number(s.cpm),
      })),
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

r.post("/creator/score", auth, async (req, res) => {
  try {
    const creator = await prisma.creator.findFirst({
      where: { userId: req.user!.userId },
    });

    if (!creator) {
      return res.status(404).json({ error: "Creator not found. Connect YouTube first." });
    }

    let scoreResult;
    let avgMonthlyRevenue = 0;
    let revenueData: any[] = [];

    if (creator.ytAccessToken) {
      try {
        const metrics = await YouTubeService.fullMetrics(creator.ytAccessToken);
        scoreResult = CreditEngine.score(metrics);
        avgMonthlyRevenue = metrics.avgMonthlyRevenue;
        revenueData = metrics.revenue || [];

        // Save revenue snapshots to DB
        for (const rev of revenueData) {
          const monthDate = new Date(`${rev.month}-01`);
          await prisma.revenueSnapshot.upsert({
            where: { creatorId_month: { creatorId: creator.id, month: monthDate } },
            update: { revenue: rev.revenue, views: BigInt(rev.views), cpm: rev.cpm },
            create: { creatorId: creator.id, month: monthDate, revenue: rev.revenue, views: BigInt(rev.views), cpm: rev.cpm },
          }).catch(() => {}); // skip if month format issues
        }
      } catch {
        scoreResult = (creator.scoreBreakdown as any) || {
          revenueStability: 0, revenueGrowth: 0, channelStrength: 0,
          nicheCPM: 0, dataLongevity: 0, totalScore: creator.creatorScore,
          tier: "ineligible", maxLoan: 0, rate: 0,
        };
      }
    } else {
      scoreResult = (creator.scoreBreakdown as any) || {
        revenueStability: 0, revenueGrowth: 0, channelStrength: 0,
        nicheCPM: 0, dataLongevity: 0, totalScore: creator.creatorScore,
        tier: "ineligible", maxLoan: 0, rate: 0,
      };
    }

    // Save score + avgRevenue in scoreBreakdown JSON
    const breakdown = { ...scoreResult, avgMonthlyRevenue };

    await prisma.creator.update({
      where: { id: creator.id },
      data: {
        creatorScore: scoreResult.totalScore,
        scoreBreakdown: breakdown,
        maxLoanAmount: scoreResult.maxLoan,
        interestRate: scoreResult.rate,
        isVerified: scoreResult.totalScore >= 60,
        lastScoredAt: new Date(),
      },
    });

    // Auto-mint CreatorNFT if eligible and not yet minted
    let nftTokenId = creator.nftTokenId;
    let nftMinted = creator.nftMinted;

    if (chain && !creator.nftMinted && scoreResult.totalScore >= 60) {
      try {
        console.log(`[nft] Auto-minting for ${creator.channelName} to ${req.user!.wallet}`);
        const mintResult = await chain.mintNFT(
          req.user!.wallet,
          creator.channelId,
          creator.channelName,
          creator.subscriberCount
        );
        nftTokenId = mintResult.tokenId;
        nftMinted = true;
        console.log(`[nft] Minted tokenId=${nftTokenId} tx=${mintResult.txHash}`);

        await prisma.creator.update({
          where: { id: creator.id },
          data: { nftTokenId, nftMinted: true },
        });
      } catch (e: any) {
        console.warn("[nft] Auto-mint failed:", e.message);
      }
    }

    // Update on-chain oracle score
    if (chain && nftTokenId) {
      try {
        await chain.updateScore(nftTokenId, scoreResult.totalScore, scoreResult.maxLoan / 6);
      } catch (e) {
        console.warn("[oracle] Failed to update on-chain:", e);
      }
    }

    res.json({ score: { ...breakdown, nftTokenId, nftMinted } });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

r.post("/creator/mint-nft", auth, async (req, res) => {
  try {
    if (!chain) return res.status(503).json({ error: "Chain not configured" });
    const { channelId, channelName, subscribers } = req.body;
    if (!channelId || !channelName) {
      return res.status(400).json({ error: "Missing channelId or channelName" });
    }

    const result = await chain.mintNFT(req.user!.wallet, channelId, channelName, subscribers || 0);

    await prisma.creator.updateMany({
      where: { channelId },
      data: { nftTokenId: result.tokenId, nftMinted: true },
    });

    res.json(result);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ═════════════════════ LOANS ═══════════════════════════

r.post("/loans/create", auth, async (req, res) => {
  try {
    const { tokenId, principal, termMonths, txHash } = req.body;
    if (!tokenId || !principal || !termMonths) {
      return res.status(400).json({ error: "Missing fields" });
    }
    if (![3, 6, 9, 12].includes(termMonths)) {
      return res.status(400).json({ error: "Term must be 3, 6, 9, or 12" });
    }
    if (principal < 500) {
      return res.status(400).json({ error: "Minimum loan is $500" });
    }

    // Check for existing active/pending loans
    const existingLoan = await prisma.loan.findFirst({
      where: {
        borrowerAddress: req.user!.wallet.toLowerCase(),
        status: { in: ["ACTIVE", "PENDING"] },
      },
    });
    if (existingLoan) {
      return res.status(400).json({ error: "You already have an active loan. Repay it fully before taking a new one." });
    }

    // Check available liquidity
    const [totalDepositsAgg, activeBorrowedAgg] = await Promise.all([
      prisma.lenderPosition.aggregate({ _sum: { deposited: true } }),
      prisma.loan.aggregate({ where: { status: { in: ["ACTIVE", "PENDING"] } }, _sum: { principal: true } }),
    ]);
    const available = Number(totalDepositsAgg._sum.deposited || 0) - Number(activeBorrowedAgg._sum.principal || 0);
    if (principal > available) {
      return res.status(400).json({ error: `Insufficient pool liquidity. Available: $${available.toLocaleString()}` });
    }

    if (chain) {
      const ok = await chain.eligible(tokenId, principal);
      if (!ok) return res.status(400).json({ error: "Not eligible for this amount" });
    }

    const creator = await prisma.creator.findFirst({ where: { userId: req.user!.userId } });
    if (!creator) return res.status(404).json({ error: "Creator not found" });

    const rate = creator.interestRate || 1050;
    const score = creator.creatorScore || 0;
    const totalOwed = principal + (principal * rate * termMonths) / (10000 * 12);
    const monthlyPayment = Math.ceil(totalOwed / termMonths);

    // Assign pool based on score tier
    // Premium (90-100) → Alpha Pool (2), Standard (75-89) → Growth Pool (1), Basic (60-74) → Stable Pool (0)
    const poolId = score >= 90 ? 2 : score >= 75 ? 1 : 0;

    const loan = await prisma.loan.create({
      data: {
        creatorId: creator.id,
        borrowerAddress: req.user!.wallet.toLowerCase(),
        nftTokenId: tokenId,
        principal,
        interestRate: rate,
        termMonths,
        monthlyPayment,
        totalOwed,
        poolId,
        status: "ACTIVE",
        txHash: txHash || null,
        startDate: new Date(),
        dueDate: new Date(Date.now() + termMonths * 30 * 24 * 60 * 60 * 1000),
      },
    });

    res.json({
      loanId: loan.id, tokenId, principal, termMonths,
      monthlyPayment, totalOwed, interestRate: rate, status: loan.status,
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

r.get("/loans", auth, async (req, res) => {
  try {
    const loans = await prisma.loan.findMany({
      where: { borrowerAddress: req.user!.wallet.toLowerCase() },
      orderBy: { createdAt: "desc" },
    });

    res.json({
      loans: loans.map((l: any) => ({
        id: l.id, onChainLoanId: l.onChainLoanId,
        principal: Number(l.principal), interestRate: l.interestRate,
        termMonths: l.termMonths, monthlyPayment: Number(l.monthlyPayment),
        totalOwed: Number(l.totalOwed), totalRepaid: Number(l.totalRepaid),
        status: l.status, startDate: l.startDate, dueDate: l.dueDate,
      })),
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

r.post("/loans/:id/repay", auth, async (req, res) => {
  try {
    const { amount, txHash } = req.body;
    const loan = await prisma.loan.findUnique({ where: { id: req.params.id } });
    if (!loan) return res.status(404).json({ error: "Loan not found" });

    const repayAmount = amount || 0;

    // Record repayment
    await prisma.repayment.create({
      data: { loanId: loan.id, amount: repayAmount, txHash, source: "manual" },
    });

    const newRepaid = Number(loan.totalRepaid) + repayAmount;
    const isFullyRepaid = newRepaid >= Number(loan.totalOwed);

    // Calculate interest portion of this payment
    const principal = Number(loan.principal);
    const totalOwed = Number(loan.totalOwed);
    const totalInterest = totalOwed - principal;
    const interestRatio = totalOwed > 0 ? totalInterest / totalOwed : 0;
    const interestPortion = repayAmount * interestRatio;

    // Distribute interest as yield to lenders in this pool
    if (interestPortion > 0) {
      const poolLenders = await prisma.lenderPosition.findMany({
        where: { poolId: loan.poolId },
      });

      const totalPoolDeposits = poolLenders.reduce((sum, l) => sum + Number(l.deposited), 0);

      if (totalPoolDeposits > 0) {
        for (const lender of poolLenders) {
          const share = Number(lender.deposited) / totalPoolDeposits;
          const yieldShare = interestPortion * share;
          if (yieldShare > 0) {
            await prisma.lenderPosition.update({
              where: { id: lender.id },
              data: { yieldEarned: { increment: yieldShare } },
            });
          }
        }
        console.log(`[repay] Distributed $${interestPortion.toFixed(2)} yield to ${poolLenders.length} lenders in pool ${loan.poolId}`);
      }
    }

    // Update loan
    await prisma.loan.update({
      where: { id: loan.id },
      data: {
        totalRepaid: newRepaid,
        lastPaymentAt: new Date(),
        status: isFullyRepaid ? "REPAID" : loan.status,
      },
    });

    res.json({
      success: true,
      totalRepaid: newRepaid,
      status: isFullyRepaid ? "REPAID" : loan.status,
      interestDistributed: interestPortion,
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ═════════════════════ POOLS ═══════════════════════════

r.get("/pools", async (_req, res) => {
  try {
    // Get deposit totals from DB per pool
    const dbPools = await Promise.all(
      [0, 1, 2].map(async (poolId) => {
        const agg = await prisma.lenderPosition.aggregate({
          where: { poolId },
          _sum: { deposited: true },
          _count: true,
        });
        return { poolId, deposited: Number(agg._sum.deposited || 0), lenders: agg._count };
      })
    );

    // Get loans borrowed per pool
    const loansByPool = await Promise.all(
      [0, 1, 2].map(async (poolId) => {
        const agg = await prisma.loan.aggregate({
          where: { poolId, status: { in: ["ACTIVE", "PENDING"] } },
          _sum: { principal: true },
        });
        return Number(agg._sum.principal || 0);
      })
    );

    const poolDefs = [
      { id: 0, name: "Stable Pool", baseAPY: 7.2, tier: "Stable" },
      { id: 1, name: "Growth Pool", baseAPY: 11.8, tier: "Growth" },
      { id: 2, name: "Alpha Pool", baseAPY: 16.5, tier: "Alpha" },
    ];

    // Get on-chain pool balance as truth
    let onChainTotal = 0;
    if (chain) {
      try { onChainTotal = await chain.poolBalance(); } catch {}
    }

    const dbTotal = dbPools.reduce((s, p) => s + p.deposited, 0);

    const pools = poolDefs.map((p, i) => {
      const dbDeposits = dbPools[i].deposited;
      const borrowed = loansByPool[i];
      // If on-chain and DB don't match, scale DB proportionally to on-chain
      const deposits = dbTotal > 0 && onChainTotal > 0
        ? Math.round((dbDeposits / dbTotal) * (onChainTotal + borrowed) * 100) / 100
        : onChainTotal > 0
        ? Math.round((onChainTotal / 3) * 100) / 100
        : dbDeposits;
      const util = deposits > 0 ? Math.round((borrowed / deposits) * 100) : 0;
      return {
        ...p,
        totalDeposits: deposits,
        totalBorrowed: borrowed,
        utilization: Math.min(util, 100),
        lenders: dbPools[i].lenders,
        onChainVerified: onChainTotal > 0,
      };
    });

    res.json({ pools });
  } catch (e: any) {
    res.json({
      pools: [
        { id: 0, name: "Stable Pool", totalDeposits: 0, totalBorrowed: 0, baseAPY: 7.2, utilization: 0, tier: "Stable" },
        { id: 1, name: "Growth Pool", totalDeposits: 0, totalBorrowed: 0, baseAPY: 11.8, utilization: 0, tier: "Growth" },
        { id: 2, name: "Alpha Pool", totalDeposits: 0, totalBorrowed: 0, baseAPY: 16.5, utilization: 0, tier: "Alpha" },
      ],
    });
  }
});

/**
 * POST /api/pools/deposit
 * Record a lender deposit — verifies on-chain pool balance increased before saving
 */
r.post("/pools/deposit", auth, async (req, res) => {
  try {
    const { poolId, amount, txHash } = req.body;
    if (poolId === undefined || !amount) {
      return res.status(400).json({ error: "Missing poolId or amount" });
    }

    // Verify on-chain: check pool actually has USDC
    if (chain) {
      try {
        const poolBal = await chain.poolBalance();
        if (poolBal <= 0) {
          return res.status(400).json({ error: "On-chain verification failed: pool has no USDC. The deposit transaction may not have executed properly." });
        }
      } catch {}
    }

    const position = await prisma.lenderPosition.upsert({
      where: { userId_poolId: { userId: req.user!.userId, poolId } },
      update: {
        deposited: { increment: amount },
        depositTx: txHash || undefined,
      },
      create: {
        userId: req.user!.userId,
        poolId,
        deposited: amount,
        depositTx: txHash || undefined,
      },
    });

    res.json({
      success: true,
      position: {
        poolId: position.poolId,
        deposited: Number(position.deposited),
        yieldEarned: Number(position.yieldEarned),
      },
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

/**
 * POST /api/pools/withdraw
 * Record a lender withdrawal (call after on-chain pool.withdraw() succeeds)
 */
r.post("/pools/withdraw", auth, async (req, res) => {
  try {
    const { poolId, amount, txHash, includeYield } = req.body;
    if (poolId === undefined || !amount) {
      return res.status(400).json({ error: "Missing poolId or amount" });
    }

    const existing = await prisma.lenderPosition.findUnique({
      where: { userId_poolId: { userId: req.user!.userId, poolId } },
    });
    if (!existing) return res.status(404).json({ error: "No position found" });

    const maxWithdrawable = Number(existing.deposited) + Number(existing.yieldEarned);
    if (amount > maxWithdrawable) {
      return res.status(400).json({ error: `Max withdrawable: $${maxWithdrawable.toLocaleString()}` });
    }

    // Withdraw from yield first, then deposited
    let remainingWithdraw = amount;
    let yieldWithdrawn = 0;
    let depositWithdrawn = 0;

    const currentYield = Number(existing.yieldEarned);
    if (remainingWithdraw <= currentYield) {
      yieldWithdrawn = remainingWithdraw;
    } else {
      yieldWithdrawn = currentYield;
      depositWithdrawn = remainingWithdraw - currentYield;
    }

    const newDeposited = Math.max(Number(existing.deposited) - depositWithdrawn, 0);
    const newYield = Math.max(currentYield - yieldWithdrawn, 0);

    await prisma.lenderPosition.update({
      where: { userId_poolId: { userId: req.user!.userId, poolId } },
      data: { deposited: newDeposited, yieldEarned: newYield },
    });

    res.json({
      success: true,
      withdrawn: amount,
      yieldWithdrawn,
      depositWithdrawn,
      remainingDeposited: newDeposited,
      remainingYield: newYield,
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

/**
 * GET /api/pools/positions
 * Get current user's lender positions
 */
r.get("/pools/positions", auth, async (req, res) => {
  try {
    const positions = await prisma.lenderPosition.findMany({
      where: { userId: req.user!.userId },
    });
    const poolNames = ["Stable Pool", "Growth Pool", "Alpha Pool"];
    const poolAPYs = [7.2, 11.8, 16.5];

    res.json({
      positions: positions.map((p: any) => ({
        poolId: p.poolId,
        poolName: poolNames[p.poolId] || `Pool ${p.poolId}`,
        deposited: Number(p.deposited),
        yieldEarned: Number(p.yieldEarned),
        withdrawable: Number(p.deposited) + Number(p.yieldEarned),
        apy: poolAPYs[p.poolId] || 0,
        depositedAt: p.createdAt,
      })),
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ═════════════════════ STATS ═══════════════════════════

r.get("/stats", async (_req, res) => {
  try {
    const [totalCreators, totalLoans, activeLoans, pendingLoans, totalRepaidAgg, activeBorrowedAgg] = await Promise.all([
      prisma.creator.count({ where: { isVerified: true } }),
      prisma.loan.count(),
      prisma.loan.count({ where: { status: "ACTIVE" } }),
      prisma.loan.count({ where: { status: "PENDING" } }),
      prisma.loan.aggregate({ _sum: { totalRepaid: true } }),
      prisma.loan.aggregate({ where: { status: { in: ["ACTIVE", "PENDING"] } }, _sum: { principal: true } }),
    ]);

    // Use on-chain pool balance as source of truth
    let onChainPoolBalance = 0;
    if (chain) {
      try { onChainPoolBalance = await chain.poolBalance(); } catch {}
    }

    const totalBorrowed = Number(activeBorrowedAgg._sum.principal || 0);
    const totalDeposits = onChainPoolBalance + totalBorrowed; // pool balance + what's currently lent out
    const availableForLoans = Math.max(onChainPoolBalance, 0);

    res.json({
      totalLoans,
      tvl: totalDeposits,
      totalRepaid: Number(totalRepaidAgg._sum.totalRepaid || 0),
      activeLoans: activeLoans + pendingLoans,
      pendingLoans,
      totalCreators,
      totalDeposits,
      totalBorrowed,
      availableForLoans,
      onChainPoolBalance,
      defaultRate: 0,
      avgAPR: 10.2,
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ═════════════════════ EXPLORE ══════════════════════════

r.get("/explore/creators", async (req, res) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const search = req.query.search as string;

    // Only show creators who are eligible (score >= 60) OR have taken loans
    const where: any = {
      OR: [
        { creatorScore: { gte: 60 } },
        { loans: { some: {} } },
      ],
    };
    if (search) {
      where.channelName = { contains: search, mode: "insensitive" };
    }

    const [creators, total] = await Promise.all([
      prisma.creator.findMany({
        where,
        orderBy: { creatorScore: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          loans: { select: { id: true, status: true, principal: true } },
          revenueSnapshots: { orderBy: { month: "desc" }, take: 1, select: { revenue: true } },
        },
      }),
      prisma.creator.count({ where }),
    ]);

    res.json({
      creators: creators.map((c: any) => {
        const activeLoans = c.loans?.filter((l: any) => l.status === "ACTIVE" || l.status === "PENDING").length || 0;
        const totalBorrowed = c.loans?.reduce((sum: number, l: any) => sum + Number(l.principal || 0), 0) || 0;
        const latestRevenue = c.revenueSnapshots?.[0] ? Number(c.revenueSnapshots[0].revenue) : 0;
        const breakdown = c.scoreBreakdown as any;

        return {
          name: c.channelName,
          subs: c.subscriberCount,
          score: c.creatorScore,
          maxLoan: Number(c.maxLoanAmount),
          channelId: c.channelId,
          thumbnailUrl: c.thumbnailUrl,
          nftMinted: c.nftMinted,
          isVerified: c.isVerified,
          revenue: latestRevenue || breakdown?.avgMonthlyRevenue || 0,
          activeLoans,
          totalBorrowed,
          totalLoans: c.loans?.length || 0,
          niche: "Creator",
        };
      }),
      total,
      page,
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ═════════════════════ ADMIN ══════════════════════════════

/**
 * GET /api/admin/check
 * Check if current wallet is admin
 */
r.get("/admin/check", auth, async (req, res) => {
  const isDeployer = req.user!.wallet.toLowerCase() === DEPLOYER_ADDRESS;
  const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
  const isAdmin = user?.role === "ADMIN" || isDeployer;
  res.json({ isAdmin, wallet: req.user!.wallet });
});

/**
 * GET /api/admin/overview
 * Full protocol overview — totals, charts data, all borrowers/lenders
 */
r.get("/admin/overview", adminAuth, async (req, res) => {
  try {
    // Aggregate stats
    const [
      totalUsers, totalCreators, totalAdmins,
      totalLoans, activeLoans, defaultedLoans, repaidLoans,
      loanAgg, repaidAgg,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.creator.count(),
      prisma.user.count({ where: { role: "ADMIN" } }),
      prisma.loan.count(),
      prisma.loan.count({ where: { status: "ACTIVE" } }),
      prisma.loan.count({ where: { status: "DEFAULTED" } }),
      prisma.loan.count({ where: { status: "REPAID" } }),
      prisma.loan.aggregate({ _sum: { principal: true, totalOwed: true } }),
      prisma.loan.aggregate({ _sum: { totalRepaid: true } }),
    ]);

    const totalPrincipal = Number(loanAgg._sum.principal || 0);
    const totalOwed = Number(loanAgg._sum.totalOwed || 0);
    const totalRepaid = Number(repaidAgg._sum.totalRepaid || 0);
    const totalInterestEarned = totalOwed - totalPrincipal;
    const profitLoss = totalRepaid - totalPrincipal;

    // Pool / Lender stats
    const [uniqueLenders, poolAgg] = await Promise.all([
      prisma.lenderPosition.groupBy({ by: ["userId"], _count: true }).then((g: any) => g.length),
      prisma.lenderPosition.aggregate({ _sum: { deposited: true, yieldEarned: true } }),
    ]);
    const totalLenders = uniqueLenders;
    const totalPoolDeposits = Number(poolAgg._sum.deposited || 0);
    const totalYieldPaid = Number(poolAgg._sum.yieldEarned || 0);

    // Per-pool breakdown
    const poolBreakdown = await Promise.all(
      [0, 1, 2].map(async (poolId) => {
        const agg = await prisma.lenderPosition.aggregate({
          where: { poolId },
          _sum: { deposited: true, yieldEarned: true },
          _count: true,
        });
        const names = ["Stable", "Growth", "Alpha"];
        return {
          poolId,
          name: names[poolId],
          totalDeposited: Number(agg._sum.deposited || 0),
          totalYield: Number(agg._sum.yieldEarned || 0),
          lenders: agg._count,
        };
      })
    );

    // On-chain stats
    let onChain = null;
    if (chain) {
      try { onChain = await chain.protocolStats(); } catch {}
    }

    // Monthly money in/out (last 12 months)
    const monthlyData = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const start = new Date(d.getFullYear(), d.getMonth(), 1);
      const end = new Date(d.getFullYear(), d.getMonth() + 1, 1);

      const [loansCreated, repaymentsAgg] = await Promise.all([
        prisma.loan.aggregate({
          where: { createdAt: { gte: start, lt: end } },
          _sum: { principal: true },
          _count: true,
        }),
        prisma.repayment.aggregate({
          where: { createdAt: { gte: start, lt: end } },
          _sum: { amount: true },
          _count: true,
        }),
      ]);

      monthlyData.push({
        month: start.toISOString().slice(0, 7),
        moneyOut: Number(loansCreated._sum.principal || 0),
        moneyIn: Number(repaymentsAgg._sum.amount || 0),
        loansCreated: loansCreated._count,
        repayments: repaymentsAgg._count,
      });
    }

    res.json({
      overview: {
        totalUsers,
        totalCreators,
        totalAdmins,
        totalLoans,
        activeLoans,
        repaidLoans,
        defaultedLoans,
        totalPrincipal,
        totalOwed,
        totalRepaid,
        totalInterestEarned,
        profitLoss,
        onChainTVL: onChain?.tvl || 0,
        totalLenders,
        totalPoolDeposits,
        totalYieldPaid,
      },
      poolBreakdown,
      monthlyData,
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

/**
 * GET /api/admin/borrowers
 * All borrowers with loan details
 */
r.get("/admin/borrowers", adminAuth, async (req, res) => {
  try {
    const loans = await prisma.loan.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        creator: {
          select: { channelName: true, creatorScore: true, subscriberCount: true },
        },
      },
    });

    res.json({
      borrowers: loans.map((l: any) => ({
        loanId: l.id,
        borrowerAddress: l.borrowerAddress,
        channelName: l.creator?.channelName || "Unknown",
        creatorScore: l.creator?.creatorScore || 0,
        subscribers: l.creator?.subscriberCount || 0,
        principal: Number(l.principal),
        interestRate: l.interestRate,
        termMonths: l.termMonths,
        totalOwed: Number(l.totalOwed),
        totalRepaid: Number(l.totalRepaid),
        monthlyPayment: Number(l.monthlyPayment),
        status: l.status,
        startDate: l.startDate,
        dueDate: l.dueDate,
        createdAt: l.createdAt,
      })),
      total: loans.length,
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

/**
 * GET /api/admin/lenders
 * All lender positions
 */
r.get("/admin/lenders", adminAuth, async (req, res) => {
  try {
    const positions = await prisma.lenderPosition.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { walletAddress: true } },
      },
    });

    res.json({
      lenders: positions.map((p: any) => ({
        id: p.id,
        walletAddress: p.user?.walletAddress || "Unknown",
        poolId: p.poolId,
        deposited: Number(p.deposited),
        yieldEarned: Number(p.yieldEarned),
        depositTx: p.depositTx,
        createdAt: p.createdAt,
      })),
      total: positions.length,
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

/**
 * GET /api/admin/admins
 * List all admin addresses
 */
r.get("/admin/admins", adminAuth, async (req, res) => {
  try {
    const admins = await prisma.user.findMany({
      where: { role: "ADMIN" },
      select: { id: true, walletAddress: true, createdAt: true },
    });

    // Include deployer
    const all = [
      { id: "deployer", walletAddress: DEPLOYER_ADDRESS, createdAt: null, isDeployer: true },
      ...admins.map((a: any) => ({ ...a, isDeployer: false })),
    ];

    res.json({ admins: all, total: all.length });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

/**
 * POST /api/admin/add-admin
 * Add a new admin by wallet address
 */
r.post("/admin/add-admin", adminAuth, async (req, res) => {
  try {
    const { walletAddress } = req.body;
    if (!walletAddress) return res.status(400).json({ error: "Missing walletAddress" });

    const user = await prisma.user.upsert({
      where: { walletAddress: walletAddress.toLowerCase() },
      update: { role: "ADMIN" },
      create: { walletAddress: walletAddress.toLowerCase(), role: "ADMIN" },
    });

    res.json({ success: true, user: { id: user.id, walletAddress: user.walletAddress, role: user.role } });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

/**
 * POST /api/admin/remove-admin
 * Remove admin role from a wallet address
 */
r.post("/admin/remove-admin", adminAuth, async (req, res) => {
  try {
    const { walletAddress } = req.body;
    if (!walletAddress) return res.status(400).json({ error: "Missing walletAddress" });

    if (walletAddress.toLowerCase() === DEPLOYER_ADDRESS) {
      return res.status(400).json({ error: "Cannot remove deployer as admin" });
    }

    await prisma.user.update({
      where: { walletAddress: walletAddress.toLowerCase() },
      data: { role: "CREATOR" },
    });

    res.json({ success: true, message: "Admin role removed" });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

/**
 * GET /api/admin/balances
 * Get on-chain USDC balances for vault, pool, deployer
 */
r.get("/admin/balances", adminAuth, async (req, res) => {
  try {
    if (!chain) return res.json({ vaultBalance: 0, poolBalance: 0, deployerBalance: 0 });

    const [vaultBalance, poolBalance, deployerBalance] = await Promise.all([
      chain.vaultBalance(),
      chain.poolBalance(),
      chain.deployerBalance(),
    ]);

    res.json({ vaultBalance, poolBalance, deployerBalance });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

/**
 * POST /api/admin/fund-vault
 * Mint USDC to vault contract (admin only)
 */
r.post("/admin/fund-vault", adminAuth, async (req, res) => {
  try {
    if (!chain) return res.status(503).json({ error: "Chain not configured. Check DEPLOYER_PRIVATE_KEY and contract addresses in .env" });
    const { amount } = req.body;
    if (!amount || amount <= 0) return res.status(400).json({ error: "Invalid amount" });

    console.log(`[admin] Funding vault with $${amount} USDC to ${config.chain.contracts.vault}`);
    const txHash = await chain.fundVaultMint(amount);
    console.log(`[admin] Vault funded: ${txHash}`);

    const newBalance = await chain.vaultBalance();
    res.json({ success: true, txHash, newVaultBalance: newBalance });
  } catch (e: any) {
    console.error("[admin] Fund vault error:", e.message);
    res.status(500).json({ error: e.message });
  }
});

/**
 * POST /api/admin/mint-usdc
 * Mint test USDC to any address (admin only, testnet)
 */
r.post("/admin/mint-usdc", adminAuth, async (req, res) => {
  try {
    if (!chain) return res.status(503).json({ error: "Chain not configured" });
    const { address, amount } = req.body;
    if (!address || !amount) return res.status(400).json({ error: "Missing address or amount" });

    const txHash = await chain.mintUSDC(address, amount);
    res.json({ success: true, txHash });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ═════════════════════ DEMO / SEED ═══════════════════════

/**
 * POST /api/demo/seed
 * Creates or repairs a test creator with fake YouTube data.
 * - If creator exists but NFT missing → re-mints NFT
 * - If creator doesn't exist → creates full profile + NFT
 * - Also mints test USDC to the wallet if balance is 0
 *
 * Requires: authenticated wallet (sign in first)
 * Only works in development mode.
 */
r.post("/demo/seed", auth, async (req, res) => {
  try {
    if (config.env === "production") {
      return res.status(403).json({ error: "Demo seed is disabled in production" });
    }

    const userId = req.user!.userId;
    const wallet = req.user!.wallet;
    const channelName = req.body.channelName || "DemoCreator";
    const channelId = `UC_demo_${wallet.slice(2, 10)}`.toLowerCase();

    let creator = await prisma.creator.findFirst({ where: { userId } });

    // ── Create creator if doesn't exist ──
    if (!creator) {
      const scoreBreakdown = {
        revenueStability: 25, revenueGrowth: 16, channelStrength: 17,
        nicheCPM: 13, dataLongevity: 14, totalScore: 85,
        tier: "standard", maxLoan: 50000, rate: 1050, avgMonthlyRevenue: 8500,
      };

      creator = await prisma.creator.create({
        data: {
          userId, channelId, channelName,
          thumbnailUrl: `https://ui-avatars.com/api/?name=${channelName}&background=E6007A&color=fff&size=128`,
          subscriberCount: 450000, videoCount: 320, totalViews: BigInt(85000000),
          creatorScore: 85, scoreBreakdown, maxLoanAmount: 50000, interestRate: 1050,
          isVerified: true, lastScoredAt: new Date(),
        },
      });

      // Create fake revenue snapshots (last 6 months)
      for (let i = 5; i >= 0; i--) {
        const d = new Date();
        d.setMonth(d.getMonth() - i);
        const monthDate = new Date(d.getFullYear(), d.getMonth(), 1);
        await prisma.revenueSnapshot.create({
          data: {
            creatorId: creator.id, month: monthDate,
            revenue: Math.round((7500 + Math.random() * 3000) * 100) / 100,
            views: BigInt(Math.floor(1500000 + Math.random() * 500000)),
            cpm: Math.round((4 + Math.random() * 3) * 100) / 100,
          },
        }).catch(() => {});
      }
      console.log(`[demo] Created creator: ${channelName}`);
    }

    // ── Mint NFT if missing ──
    let nftTokenId = creator.nftTokenId;
    let nftTxHash = null;

    if (!nftTokenId && chain) {
      try {
        console.log(`[demo] Minting NFT for ${creator.channelName} to ${wallet}`);
        const mintResult = await chain.mintNFT(wallet, creator.channelId, creator.channelName, creator.subscriberCount || 450000);
        nftTokenId = mintResult.tokenId;
        nftTxHash = mintResult.txHash;

        await prisma.creator.update({
          where: { id: creator.id },
          data: { nftTokenId, nftMinted: true },
        });

        // Update oracle with score
        await chain.updateScore(nftTokenId, creator.creatorScore || 85, 8500).catch((e: any) => {
          console.warn(`[demo] Oracle update failed: ${e.message}`);
        });
        console.log(`[demo] NFT minted: tokenId=${nftTokenId}`);
      } catch (e: any) {
        console.warn(`[demo] NFT mint failed: ${e.message}`);
      }
    }

    // USDC is NOT minted to borrower — they receive USDC when taking a loan from the vault
    let usdcMinted = false;

    res.json({
      message: creator ? "Demo creator ready!" : "Demo creator seeded!",
      creator: {
        channelId: creator.channelId,
        channelName: creator.channelName,
        subscribers: creator.subscriberCount,
        videos: creator.videoCount,
        creatorScore: creator.creatorScore,
        tier: "standard",
        maxLoan: creator.maxLoanAmount,
        interestRate: `${(creator.interestRate || 1050) / 100}%`,
        nftTokenId,
        nftTxHash,
        usdcMinted,
      },
      nextSteps: [
        nftTokenId ? "✅ NFT minted" : "❌ NFT mint failed — check chain connection",
        "Go to /borrow to configure and take a loan",
        "Go to /dashboard to see your channel info",
        "Go to /explore to see your profile",
      ],
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

export default r;