"use client";

import Link from "next/link";
import { motion, useMotionValue, useTransform, useSpring } from "framer-motion";
import { useEffect, useState, useRef, ReactNode } from "react";
import { api } from "../services/api";

// ─── 3D Tilt Card Component ─────────────────────────────
function Card3D({ children, className = "", glowColor = "#E6007A" }: { children: ReactNode; className?: string; glowColor?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);

  const rotateX = useSpring(useTransform(y, [-0.5, 0.5], [8, -8]), { stiffness: 300, damping: 30 });
  const rotateY = useSpring(useTransform(x, [-0.5, 0.5], [-8, 8]), { stiffness: 300, damping: 30 });

  function handleMouse(e: React.MouseEvent) {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    x.set((e.clientX - rect.left) / rect.width - 0.5);
    y.set((e.clientY - rect.top) / rect.height - 0.5);
  }

  function handleLeave() { x.set(0); y.set(0); }

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMouse}
      onMouseLeave={handleLeave}
      style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
      className={`relative group cursor-default ${className}`}
    >
      {/* Glow effect on hover */}
      <div
        className="absolute -inset-px rounded-[inherit] opacity-0 group-hover:opacity-100 transition-opacity duration-500 blur-sm"
        style={{ background: `linear-gradient(135deg, ${glowColor}20, transparent, ${glowColor}10)` }}
      />
      <div className="relative glass rounded-2xl overflow-hidden h-full" style={{ transform: "translateZ(0)" }}>
        {/* Reflection sheen */}
        <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none"
          style={{ background: "linear-gradient(105deg, transparent 40%, rgba(255,255,255,0.03) 45%, transparent 50%)" }} />
        {children}
      </div>
    </motion.div>
  );
}

// ─── Animated Counter ────────────────────────────────────
function Counter({ end, prefix = "", suffix = "" }: { end: number; prefix?: string; suffix?: string }) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    let start = 0;
    const step = end / 60;
    const t = setInterval(() => {
      start += step;
      if (start >= end) { setVal(end); clearInterval(t); }
      else setVal(Math.floor(start));
    }, 16);
    return () => clearInterval(t);
  }, [end]);
  return <>{prefix}{val.toLocaleString()}{suffix}</>;
}

// ─── Data ────────────────────────────────────────────────

const FEATURES = [
  {
    icon: "🎬", title: "Social media Revenue Staking",
    desc: "Connect your monetized Social media channel and use your ad revenue as collateral. No selling content, no giving up equity.",
    color: "#FF3B5C", tag: "CORE",
  },
  {
    icon: "🤖", title: "AI Credit Scoring",
    desc: "5-factor AI model analyzes revenue stability, growth rate, channel strength, niche CPM, and data longevity to score 0-100.",
    color: "#E6007A", tag: "AI",
  },
  {
    icon: "⚡", title: "Instant On-Chain Loans",
    desc: "Choose your amount and term. USDC disbursed directly to your wallet on Polkadot Hub in seconds. 3-12 month terms.",
    color: "#FFB800", tag: "DEFI",
  },
  {
    icon: "🛡️", title: "Polkadot Shared Security",
    desc: "Built on Polkadot Hub with relay chain security. Cross-chain interoperability and ultra-low transaction fees.",
    color: "#6D28D9", tag: "SECURITY",
  },
  {
    icon: "🎨", title: "Creator NFT Positions",
    desc: "Each verified channel mints an ERC-721 NFT. Locked as collateral during loans. Composable across Polkadot DeFi.",
    color: "#06B6D4", tag: "NFT",
  },
  {
    icon: "💰", title: "3-Tier Lending Pools",
    desc: "Lenders earn 7.2-16.5% APY across Stable, Growth, and Alpha pools. Yield from creator loan interest payments.",
    color: "#00E68A", tag: "YIELD",
  },
];

const STEPS = [
  { n: "01", icon: "🔗", title: "Connect & Verify", desc: "Link wallet + Social media via OAuth. We verify YPP membership and pull 12 months of revenue analytics." },
  { n: "02", icon: "📊", title: "AI Scores You", desc: "Our credit engine analyzes 5 factors and computes your Creator Score. Score 60+ to qualify." },
  { n: "03", icon: "💸", title: "Get Your Loan", desc: "Configure amount, pick 3-12 month term. USDC sent to your wallet. Repay monthly from ad revenue." },
];

const TIERS = [
  { tier: "Premium", score: "90-100", apr: "8.0%", ltv: "50%", color: "#00E68A" },
  { tier: "Standard", score: "75-89", apr: "10.5%", ltv: "40%", color: "#E6007A" },
  { tier: "Basic", score: "60-74", apr: "13.0%", ltv: "30%", color: "#FFB800" },
];

export default function HomePage() {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.stats().then(setStats).catch(() => {}).finally(() => setLoading(false));
  }, []);

  return (
    <main className="overflow-hidden" style={{ perspective: "1200px" }}>

      {/* ═══════════════ HERO ═══════════════ */}
      <section className="relative min-h-[80vh] md:min-h-[95vh] flex items-center justify-center">
        <div className="absolute inset-0 bg-hero-glow" />
        <div className="absolute inset-0 bg-dot-mesh" />

        {/* Orbiting particles */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] opacity-15">
          {[
            { size: "w-3 h-3", color: "bg-dot-pink", delay: "0s", dur: "20s" },
            { size: "w-2 h-2", color: "bg-dot-purple", delay: "-5s", dur: "15s" },
            { size: "w-4 h-4", color: "bg-dot-cyan/50", delay: "-10s", dur: "25s" },
            { size: "w-1.5 h-1.5", color: "bg-white/60", delay: "-7s", dur: "18s" },
            { size: "w-2.5 h-2.5", color: "bg-warning/40", delay: "-13s", dur: "22s" },
          ].map((p, i) => (
            <div key={i} className={`absolute rounded-full ${p.size} ${p.color} animate-orbit`}
              style={{ animationDelay: p.delay, animationDuration: p.dur }} />
          ))}
        </div>

        <div className="relative max-w-7xl mx-auto px-6 text-center z-10">
          <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6 }}
            className="inline-flex items-center gap-2 bg-dot-pink/10 border border-dot-pink/20 px-5 py-2 rounded-full text-sm text-dot-pink font-medium mb-8"
          >
            <span className="w-2 h-2 rounded-full bg-dot-pink animate-pulse" />
            Live on Polkadot Hub
          </motion.div>

          <motion.h1 initial={{ opacity: 0, y: 50 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
            className="text-3xl sm:text-5xl md:text-7xl lg:text-[5.5rem] font-display font-extrabold tracking-tight leading-[1.03] mb-8"
          >
            <span className="text-white">DeFi Lending for</span>
            <br />
            <span className="text-gradient">Social media Creators</span>
          </motion.h1>

          <motion.p initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
            className="text-lg md:text-xl text-soft max-w-2xl mx-auto mb-12 leading-relaxed font-light"
          >
            Stake your monetized channel as collateral. Borrow stablecoins instantly.
            Repay from ad revenue. Built on Polkadot Hub.
          </motion.p>

          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }}
            className="flex gap-4 justify-center flex-wrap"
          >
            <Link href="/borrow" className="relative bg-gradient-to-r from-dot-pink to-dot-purple text-white font-semibold px-9 py-4 rounded-2xl text-base transition-all hover:-translate-y-1 hover:shadow-[0_20px_60px_-12px_#E6007A50]">
              Start Borrowing →
            </Link>
            <Link href="/lend" className="glass hover:bg-bg-hover text-white font-medium px-9 py-4 rounded-2xl text-base transition-all hover:-translate-y-0.5">
              Earn 7-16% APY
            </Link>
          </motion.div>
        </div>
      </section>

      {/* ═══════════════ LIVE STATS ═══════════════ */}
      <section className="max-w-6xl mx-auto px-6 -mt-12 relative z-20">
        <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
          className="grid grid-cols-2 md:grid-cols-5 gap-px rounded-2xl overflow-hidden border border-border/40 glass-strong"
        >
          {loading
            ? Array(5).fill(0).map((_, i) => (
                <div key={i} className="bg-bg-card/40 p-7 text-center animate-pulse">
                  <div className="h-8 bg-bg-hover rounded w-16 mx-auto mb-2" />
                  <div className="h-3 bg-bg-hover rounded w-24 mx-auto" />
                </div>
              ))
            : [
                { label: "Pool TVL", value: stats?.totalDeposits > 0 ? (stats.totalDeposits >= 1e6 ? `$${(stats.totalDeposits / 1e6).toFixed(2)}M` : `$${(stats.totalDeposits / 1e3).toFixed(1)}K`) : "$0" },
                { label: "Available for Loans", value: stats?.availableForLoans > 0 ? (stats.availableForLoans >= 1e6 ? `$${(stats.availableForLoans / 1e6).toFixed(2)}M` : `$${(stats.availableForLoans / 1e3).toFixed(1)}K`) : "$0" },
                { label: "Active Loans", value: String(stats?.activeLoans ?? 0) },
                { label: "Avg APR", value: `${stats?.avgAPR ?? 10.2}%` },
                { label: "Creators", value: String(stats?.totalCreators ?? 0) },
              ].map((s, i) => (
                <motion.div key={i} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.08 }} viewport={{ once: true }}
                  className="bg-bg-card/30 p-7 text-center backdrop-blur-xl"
                >
                  <div className="text-2xl font-display font-bold tracking-tight mb-1">{s.value}</div>
                  <div className="text-[10px] text-muted font-mono tracking-widest uppercase">{s.label}</div>
                </motion.div>
              ))
          }
        </motion.div>
      </section>

      {/* ═══════════════ FEATURES — 3D CARDS ═══════════════ */}
      <section className="max-w-7xl mx-auto px-6 py-32">
        <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} className="text-center mb-16">
          <span className="text-dot-pink font-mono text-sm tracking-widest uppercase">PROTOCOL FEATURES</span>
          <h2 className="text-4xl md:text-5xl font-display font-bold mt-3 mb-4">
            Everything You Need to <span className="text-gradient">Unlock Value</span>
          </h2>
          <p className="text-soft text-lg font-light max-w-xl mx-auto">
            A complete DeFi lending stack built specifically for the creator economy.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {FEATURES.map((f, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 40 }} whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1, duration: 0.6 }} viewport={{ once: true }}
            >
              <Card3D glowColor={f.color}>
                <div className="p-7 h-full flex flex-col">
                  {/* Tag */}
                  <div className="flex justify-between items-start mb-5">
                    <div className="w-14 h-14 rounded-2xl flex items-center justify-center text-3xl"
                      style={{ background: `${f.color}12`, border: `1px solid ${f.color}25` }}>
                      {f.icon}
                    </div>
                    <span className="text-[9px] font-mono font-bold tracking-[0.2em] px-2.5 py-1 rounded-md"
                      style={{ color: f.color, background: `${f.color}12`, border: `1px solid ${f.color}20` }}>
                      {f.tag}
                    </span>
                  </div>

                  <h3 className="text-lg font-display font-bold mb-3 text-white">{f.title}</h3>
                  <p className="text-sm text-soft leading-relaxed flex-1">{f.desc}</p>

                  {/* Bottom accent line */}
                  <div className="mt-5 h-px w-full relative overflow-hidden">
                    <div className="absolute inset-0" style={{ background: `linear-gradient(90deg, transparent, ${f.color}40, transparent)` }} />
                  </div>
                </div>
              </Card3D>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ═══════════════ HOW IT WORKS ═══════════════ */}
      <section className="max-w-6xl mx-auto px-6 pb-32">
        <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} className="text-center mb-16">
          <span className="text-dot-cyan font-mono text-sm tracking-widest uppercase">HOW IT WORKS</span>
          <h2 className="text-4xl md:text-5xl font-display font-bold mt-3">
            Three Steps to <span className="text-gradient-accent">Your Loan</span>
          </h2>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {STEPS.map((s, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 40 }} whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.15, duration: 0.6 }} viewport={{ once: true }}
            >
              <Card3D glowColor={["#FF3B5C", "#E6007A", "#00E68A"][i]}>
                <div className="p-8 text-center">
                  {/* Step number with glowing ring */}
                  <div className="relative w-16 h-16 mx-auto mb-6">
                    <div className="absolute inset-0 rounded-full animate-glow-pulse"
                      style={{ boxShadow: `0 0 30px ${["#FF3B5C", "#E6007A", "#00E68A"][i]}20` }} />
                    <div className="relative w-16 h-16 rounded-full bg-bg-el border border-border-light flex items-center justify-center">
                      <span className="text-2xl">{s.icon}</span>
                    </div>
                    <div className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-dot-pink text-white text-[10px] font-bold flex items-center justify-center font-mono">
                      {s.n}
                    </div>
                  </div>

                  <h3 className="text-xl font-display font-bold mb-3">{s.title}</h3>
                  <p className="text-sm text-soft leading-relaxed">{s.desc}</p>
                </div>
              </Card3D>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ═══════════════ SCORE TIERS ═══════════════ */}
      <section className="max-w-4xl mx-auto px-6 pb-32">
        <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} className="text-center mb-12">
          <span className="text-warning font-mono text-sm tracking-widest uppercase">CREDIT TIERS</span>
          <h2 className="text-3xl font-display font-bold mt-3">Score Determines Your Rate</h2>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          {TIERS.map((t, i) => (
            <motion.div key={i} initial={{ opacity: 0, scale: 0.9 }} whileInView={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.1 }} viewport={{ once: true }}
            >
              <Card3D glowColor={t.color}>
                <div className="p-6 text-center">
                  <div className="text-xs font-mono font-bold tracking-[0.15em] mb-3 px-3 py-1 rounded-lg inline-block"
                    style={{ color: t.color, background: `${t.color}12`, border: `1px solid ${t.color}20` }}>
                    {t.tier.toUpperCase()}
                  </div>
                  <div className="text-3xl font-display font-extrabold mb-1" style={{ color: t.color }}>
                    {t.apr}
                  </div>
                  <div className="text-[10px] text-muted font-mono tracking-widest mb-4">APR</div>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between"><span className="text-muted">Score</span><span className="font-semibold">{t.score}</span></div>
                    <div className="flex justify-between"><span className="text-muted">Max LTV</span><span className="font-semibold">{t.ltv}</span></div>
                  </div>
                </div>
              </Card3D>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ═══════════════ CTA ═══════════════ */}
      <section className="max-w-6xl mx-auto px-6 pb-28">
        <motion.div initial={{ opacity: 0, scale: 0.95 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }}
          className="relative rounded-3xl p-10 md:p-20 text-center overflow-hidden"
        >
          <div className="absolute inset-0 bg-gradient-to-br from-dot-pink/10 via-transparent to-dot-purple/5 border border-dot-pink/15 rounded-3xl" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,#E6007A0D,transparent_70%)]" />

          {/* Floating particles */}
          {[
            { cls: "top-8 left-16 w-2 h-2 bg-dot-pink/30" },
            { cls: "bottom-12 right-20 w-3 h-3 bg-dot-purple/20" },
            { cls: "top-1/2 right-10 w-1.5 h-1.5 bg-dot-cyan/30" },
            { cls: "top-16 right-1/3 w-2 h-2 bg-warning/20" },
          ].map((p, i) => (
            <div key={i} className={`absolute rounded-full animate-float ${p.cls}`} style={{ animationDelay: `${-i * 1.5}s` }} />
          ))}

          <h2 className="text-4xl md:text-5xl font-display font-bold mb-5 relative">
            Ready to <span className="text-gradient">Unlock</span> Your Revenue?
          </h2>
          <p className="text-soft mb-10 relative text-lg font-light">
            {stats?.totalCreators ? `${stats.totalCreators} creators already on SocialFi` : "Join the creator economy revolution"}
          </p>
          <div className="flex gap-4 justify-center relative">
            <Link href="/borrow" className="bg-gradient-to-r from-dot-pink to-dot-purple text-white font-semibold px-10 py-4 rounded-2xl text-base transition-all hover:-translate-y-1 hover:shadow-[0_20px_60px_-12px_#E6007A50]">
              Start Borrowing
            </Link>
            <Link href="/explore" className="glass hover:bg-bg-hover text-white font-medium px-10 py-4 rounded-2xl text-base transition-all">
              Explore Creators
            </Link>
          </div>
        </motion.div>
      </section>

      {/* ═══════════════ FOOTER ═══════════════ */}
      <footer className="border-t border-border/40 bg-bg-card/20 backdrop-blur-xl py-14 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex justify-between items-center mb-8">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-dot-pink to-dot-purple flex items-center justify-center font-display font-bold text-sm">S</div>
              <span className="font-display font-bold text-lg">SocialFi</span>
            </div>
            <div className="flex gap-6">
              {["Docs", "GitHub"].map((l) => (
                <a key={l} href="#" className="text-muted hover:text-dot-pink transition-colors text-sm">{l}</a>
              ))}
            </div>
          </div>
          <div className="flex justify-between items-center pt-6 border-t border-border/30">
            <span className="text-xs text-muted font-mono">Built on Polkadot Hub · Chain ID 420420417</span>
            <span className="text-xs text-muted font-mono">&copy; 2026 SocialFi Protocol</span>
          </div>
        </div>
      </footer>
    </main>
  );
}