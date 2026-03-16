"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { api } from "../services/api";

function StatCard({ label, value, i }: { label: string; value: string; i: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
      transition={{ delay: i * 0.08, duration: 0.5 }} viewport={{ once: true }}
      className="bg-bg-card/40 p-6 text-center backdrop-blur-xl"
    >
      <div className="text-2xl font-display font-bold tracking-tight mb-1 text-white">{value}</div>
      <div className="text-[11px] text-muted font-medium tracking-widest uppercase">{label}</div>
    </motion.div>
  );
}

export default function HomePage() {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.stats().then(setStats).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const statItems = stats ? [
    { label: "Total Value Locked", value: stats.tvl > 0 ? `$${(stats.tvl / 1e6).toFixed(2)}M` : "$0" },
    { label: "Total Loans", value: String(stats.totalLoans ?? 0) },
    { label: "Active Loans", value: String(stats.activeLoans ?? 0) },
    { label: "Avg APR", value: `${stats.avgAPR ?? 0}%` },
    { label: "Default Rate", value: `${stats.defaultRate ?? 0}%` },
  ] : Array(5).fill({ label: "—", value: "—" });

  return (
    <main className="overflow-hidden">
      <section className="relative min-h-[90vh] flex items-center justify-center">
        <div className="absolute inset-0 bg-hero-glow" />
        <div className="absolute inset-0 bg-dot-mesh" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] opacity-20">
          <div className="absolute w-3 h-3 rounded-full bg-dot-pink animate-orbit" />
          <div className="absolute w-2 h-2 rounded-full bg-dot-purple animate-orbit" style={{ animationDelay: "-5s", animationDuration: "15s" }} />
          <div className="absolute w-4 h-4 rounded-full bg-dot-cyan/50 animate-orbit" style={{ animationDelay: "-10s", animationDuration: "25s" }} />
        </div>
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] rounded-full border border-dot-pink/10 animate-spin-slow" />

        <div className="relative max-w-7xl mx-auto px-6 text-center z-10">
          <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
            className="inline-flex items-center gap-2 bg-dot-pink/10 border border-dot-pink/20 px-5 py-2 rounded-full text-sm text-dot-pink font-medium mb-8"
          >
            <span className="w-2 h-2 rounded-full bg-dot-pink animate-pulse" />
            Live on Polkadot Hub TestNet
          </motion.div>

          <motion.h1 initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.8 }}
            className="text-5xl md:text-7xl lg:text-8xl font-display font-extrabold tracking-tight leading-[1.05] mb-7"
          >
            <span className="text-white">Unlock Liquidity</span><br />
            <span className="text-gradient">from Your Revenue</span>
          </motion.h1>

          <motion.p initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
            className="text-lg md:text-xl text-soft max-w-2xl mx-auto mb-12 leading-relaxed font-light"
          >
            Stake your monetized YouTube channel as collateral and access instant crypto loans.
          </motion.p>

          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }}
            className="flex gap-4 justify-center flex-wrap"
          >
            <Link href="/borrow" className="bg-gradient-to-r from-dot-pink to-dot-purple text-white font-semibold px-8 py-4 rounded-2xl transition-all hover:-translate-y-1 hover:shadow-[0_20px_60px_-15px_#E6007A50]">
              Start Borrowing →
            </Link>
            <Link href="/lend" className="glass hover:bg-bg-hover text-white font-medium px-8 py-4 rounded-2xl transition-all">
              Earn as Lender
            </Link>
          </motion.div>
        </div>
      </section>

      {/* Stats from API */}
      <section className="max-w-6xl mx-auto px-6 -mt-10 relative z-20">
        <div className="grid grid-cols-5 gap-px rounded-2xl overflow-hidden border border-border/40 glass-strong">
          {loading
            ? Array(5).fill(0).map((_, i) => (
                <div key={i} className="bg-bg-card/40 p-6 text-center animate-pulse">
                  <div className="h-7 bg-bg-hover rounded w-16 mx-auto mb-2" />
                  <div className="h-3 bg-bg-hover rounded w-20 mx-auto" />
                </div>
              ))
            : statItems.map((s, i) => <StatCard key={i} label={s.label} value={s.value} i={i} />)
          }
        </div>
      </section>

      {/* How it works */}
      <section className="max-w-6xl mx-auto px-6 py-28">
        <div className="text-center mb-16">
          <h2 className="text-4xl font-display font-bold mb-3">How It Works</h2>
          <p className="text-soft text-lg font-light">Three steps to unlock your creator capital</p>
        </div>
        <div className="grid md:grid-cols-3 gap-6 stagger">
          {[
            { n: "01", icon: "🎬", title: "Connect & Verify", desc: "Link your YouTube channel via OAuth. We verify YPP membership and pull revenue data." },
            { n: "02", icon: "📊", title: "AI Credit Score", desc: "Our engine scores revenue stability, growth, niche CPM, and engagement." },
            { n: "03", icon: "💰", title: "Receive Loan", desc: "Choose amount and term. Stablecoins sent to your wallet on Polkadot Hub." },
          ].map((s, i) => (
            <motion.div key={i} whileHover={{ y: -6 }} className="glass rounded-2xl p-8 group cursor-default">
              <div className="text-4xl mb-5 group-hover:scale-110 transition-transform">{s.icon}</div>
              <div className="text-xs font-mono text-dot-pink mb-2 tracking-widest">{s.n}</div>
              <h3 className="text-xl font-display font-semibold mb-3">{s.title}</h3>
              <p className="text-sm text-soft leading-relaxed">{s.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="max-w-6xl mx-auto px-6 pb-28">
        <div className="relative rounded-3xl p-20 text-center overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-dot-pink/10 via-transparent to-dot-purple/5 border border-dot-pink/15 rounded-3xl" />
          <h2 className="text-4xl font-display font-bold mb-4 relative">Ready to Unlock Your Revenue?</h2>
          <p className="text-soft mb-10 relative font-light">
            {stats?.totalCreators ? `${stats.totalCreators} creators already on SocialFi` : "Join creators on SocialFi"}
          </p>
          <Link href="/borrow" className="relative bg-gradient-to-r from-dot-pink to-dot-purple text-white font-semibold px-12 py-4 rounded-2xl inline-block transition-all hover:-translate-y-1">
            Get Started Now
          </Link>
        </div>
      </section>

      <footer className="border-t border-border/40 bg-bg-card/30 py-12 px-6">
        <div className="max-w-7xl mx-auto flex justify-between items-center text-sm">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-dot-pink to-dot-purple flex items-center justify-center font-display font-bold text-xs">S</div>
            <span className="font-display font-semibold">SocialFi</span>
            <span className="text-muted font-mono text-xs">Polkadot Hub</span>
          </div>
          <span className="text-xs text-muted font-mono">&copy; 2026</span>
        </div>
      </footer>
    </main>
  );
}