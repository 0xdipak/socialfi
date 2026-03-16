import { Router, Request, Response } from "express";
import { PrismaClient } from "@prisma/client";
import { auth, signJwt, verifySignature } from "../middleware/auth";
import { YouTubeService } from "../services/youtube.service";
import { CreditEngine } from "../services/credit.service";
import { BlockchainService } from "../services/blockchain.service";
import { config } from "../config";
import { v4 as uuid } from "uuid";

const r = Router();
const prisma = new PrismaClient();

let chain: BlockchainService | null = null;
try {
  if (config.chain.privateKey) chain = new BlockchainService();
} catch (e) {
  console.warn("[chain] Not connected — running in mock mode");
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

    const user = await prisma.user.upsert({
      where: { walletAddress: address },
      update: {},
      create: { walletAddress: address, role: "CREATOR" },
    });

    const token = signJwt({ userId: user.id, wallet: address, role: user.role });
    res.json({ token, user: { id: user.id, walletAddress: address } });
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

    if (!creator) {
      return res.json({ connected: false });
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
    const { tokenId, principal, termMonths } = req.body;
    if (!tokenId || !principal || !termMonths) {
      return res.status(400).json({ error: "Missing fields" });
    }
    if (![3, 6, 9, 12].includes(termMonths)) {
      return res.status(400).json({ error: "Term must be 3, 6, 9, or 12" });
    }
    if (principal < 500) {
      return res.status(400).json({ error: "Minimum loan is $500" });
    }

    if (chain) {
      const ok = await chain.eligible(tokenId, principal);
      if (!ok) return res.status(400).json({ error: "Not eligible for this amount" });
    }

    const creator = await prisma.creator.findFirst({ where: { userId: req.user!.userId } });
    if (!creator) return res.status(404).json({ error: "Creator not found" });

    const rate = creator.interestRate || 1050;
    const totalOwed = principal + (principal * rate * termMonths) / (10000 * 12);
    const monthlyPayment = Math.ceil(totalOwed / termMonths);

    const loan = await prisma.loan.create({
      data: {
        creatorId: creator.id,
        borrowerAddress: req.user!.wallet,
        nftTokenId: tokenId,
        principal,
        interestRate: rate,
        termMonths,
        monthlyPayment,
        totalOwed,
        status: "PENDING",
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
      where: { borrowerAddress: req.user!.wallet },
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

    await prisma.repayment.create({
      data: { loanId: loan.id, amount: amount || 0, txHash, source: "manual" },
    });

    const newRepaid = Number(loan.totalRepaid) + (amount || 0);
    const isFullyRepaid = newRepaid >= Number(loan.totalOwed);

    await prisma.loan.update({
      where: { id: loan.id },
      data: {
        totalRepaid: newRepaid,
        lastPaymentAt: new Date(),
        status: isFullyRepaid ? "REPAID" : loan.status,
      },
    });

    res.json({ success: true, totalRepaid: newRepaid, status: isFullyRepaid ? "REPAID" : loan.status });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ═════════════════════ POOLS ═══════════════════════════

r.get("/pools", async (_req, res) => {
  if (chain) {
    try {
      const tvl = await chain.poolTVL();
      if (tvl > 0) {
        return res.json({ pools: [
          { id: 0, name: "Stable Pool", totalDeposits: tvl * 0.5, totalBorrowed: tvl * 0.34, baseAPY: 7.2, utilization: 68, tier: "Stable" },
          { id: 1, name: "Growth Pool", totalDeposits: tvl * 0.32, totalBorrowed: tvl * 0.26, baseAPY: 11.8, utilization: 82, tier: "Growth" },
          { id: 2, name: "Alpha Pool", totalDeposits: tvl * 0.18, totalBorrowed: tvl * 0.16, baseAPY: 16.5, utilization: 91, tier: "Alpha" },
        ]});
      }
    } catch {}
  }
  res.json({
    pools: [
      { id: 0, name: "Stable Pool", totalDeposits: 0, totalBorrowed: 0, baseAPY: 7.2, utilization: 0, tier: "Stable" },
      { id: 1, name: "Growth Pool", totalDeposits: 0, totalBorrowed: 0, baseAPY: 11.8, utilization: 0, tier: "Growth" },
      { id: 2, name: "Alpha Pool", totalDeposits: 0, totalBorrowed: 0, baseAPY: 16.5, utilization: 0, tier: "Alpha" },
    ],
  });
});

// ═════════════════════ STATS ═══════════════════════════

r.get("/stats", async (_req, res) => {
  try {
    const [totalCreators, totalLoans, activeLoans, totalRepaid] = await Promise.all([
      prisma.creator.count({ where: { isVerified: true } }),
      prisma.loan.count(),
      prisma.loan.count({ where: { status: "ACTIVE" } }),
      prisma.loan.aggregate({ _sum: { totalRepaid: true } }),
    ]);

    let onChainStats = null;
    if (chain) {
      try { onChainStats = await chain.protocolStats(); } catch {}
    }

    res.json({
      totalLoans: onChainStats?.totalLoans ?? totalLoans,
      tvl: onChainStats?.tvl ?? 0,
      totalRepaid: onChainStats?.totalRepaid ?? Number(totalRepaid._sum.totalRepaid || 0),
      activeLoans: onChainStats?.activeLoans ?? activeLoans,
      totalCreators,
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

export default r;