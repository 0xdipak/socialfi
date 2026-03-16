/**
 * Seed script — populate dev DB with sample data
 * Usage: npm run db:seed
 *
 * Uncomment and use with Prisma when DB is running:
 *
 * import { PrismaClient } from "@prisma/client";
 * const prisma = new PrismaClient();
 *
 * const user = await prisma.user.create({
 *   data: {
 *     walletAddress: "0x5A498a4520b56Fe0119Bd3D8D032D53c65c035a7",
 *     role: "CREATOR",
 *     kycStatus: "VERIFIED",
 *     creator: {
 *       create: {
 *         channelId: "UCabc123",
 *         channelName: "TechVault",
 *         subscriberCount: 2_400_000,
 *         videoCount: 342,
 *         totalViews: BigInt(180_000_000),
 *         creatorScore: 92,
 *         maxLoanAmount: 110_400,
 *         interestRate: 800,
 *         isVerified: true,
 *         nftTokenId: 1,
 *         nftMinted: true,
 *       },
 *     },
 *   },
 * });
 */

console.log("Seed script — uncomment Prisma code when DB is ready");
