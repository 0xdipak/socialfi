/**
 * Revenue Poller — BullMQ background job
 *
 * In production:
 *   Daily 3am UTC — poll YouTube analytics for all creators
 *   Hourly        — check for missed loan payments
 *
 * Each poll: refresh token → fetch revenue → recalc score → update oracle on-chain
 */

export function setupJobs() {
  console.log("[jobs] Revenue poller ready (BullMQ cron disabled in dev)");

  // Production with BullMQ:
  //
  // import { Queue, Worker } from "bullmq";
  // import IORedis from "ioredis";
  //
  // const redis = new IORedis(config.redis.url);
  // const queue = new Queue("revenue", { connection: redis });
  //
  // await queue.add("daily-poll", {}, { repeat: { cron: "0 3 * * *" } });
  // await queue.add("payment-check", {}, { repeat: { cron: "0 * * * *" } });
  //
  // new Worker("revenue", async (job) => {
  //   if (job.name === "daily-poll")    await pollAllCreators();
  //   if (job.name === "payment-check") await checkMissedPayments();
  // }, { connection: redis });
}
