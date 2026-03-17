import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import { config } from "./config";
import routes from "./routes/api";
import { setupJobs } from "./jobs/revenuePoller";

const app = express();

// ─── Middleware ────────────────────────────────
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors({
  origin: function(origin, callback) {
    const allowed = [
      config.frontendUrl,
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "https://socialfi-self.vercel.app",
    ];
    // Allow requests with no origin (mobile apps, curl, etc)
    if (!origin) return callback(null, true);
    // Allow any vercel preview deployments
    if (origin.endsWith(".vercel.app") || allowed.includes(origin)) {
      return callback(null, true);
    }
    callback(null, false);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));
app.use(express.json({ limit: "10mb" }));
app.use(morgan("dev"));
app.use("/api/", rateLimit({ windowMs: 15 * 60_000, max: 200 }));

// ─── Routes ───────────────────────────────────
app.use("/api", routes);

app.get("/health", (_, res) => {
  res.json({
    status: "ok",
    chain: "polkadot-hub-testnet",
    chainId: config.chain.chainId,
    env: config.env,
  });
});

// ─── Error handler ────────────────────────────
app.use((err: Error, _: express.Request, res: express.Response, __: express.NextFunction) => {
  console.error("[error]", err.message);
  res.status(500).json({ error: config.env === "production" ? "Internal error" : err.message });
});

// ─── Start ────────────────────────────────────
app.listen(config.port, () => {
  console.log(`
  ┌────────────────────────────────────────────┐
  │  SocialStake API                           │
  │  http://localhost:${config.port}                    │
  │  Chain: Polkadot Hub TestNet (420420417)   │
  │  Env: ${config.env}                        │
  └────────────────────────────────────────────┘
  `);
  setupJobs();
});