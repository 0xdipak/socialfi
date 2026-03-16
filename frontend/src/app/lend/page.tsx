"use client";

import { useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { motion } from "framer-motion";
import { api } from "../../services/api";

const POOL_STYLES: Record<string, { gradient: string; glow: string }> = {
  Stable: { gradient: "from-success to-emerald-400", glow: "#00E68A" },
  Growth: { gradient: "from-warning to-orange-400", glow: "#FFB800" },
  Alpha:  { gradient: "from-dot-pink to-dot-purple", glow: "#E6007A" },
};

export default function LendPage() {
  const { isConnected } = useAccount();
  const [pools, setPools] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getPools()
      .then((d) => setPools(d.pools || []))
      .catch(() => setPools([]))
      .finally(() => setLoading(false));
  }, []);

  if (!isConnected) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-display font-bold mb-4">Connect Wallet</h2>
          <p className="text-soft mb-6 font-light">Connect to start earning yield</p>
          <ConnectButton />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-6 py-10">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-3xl font-display font-bold mb-2">Earn by Lending</h1>
        <p className="text-soft mb-12 font-light">Deposit stablecoins into risk-tiered pools. Earn yield from creator loan interest.</p>
      </motion.div>

      <div className="grid grid-cols-3 gap-6 mb-12 stagger">
        {loading
          ? Array(3).fill(0).map((_, i) => (
              <div key={i} className="glass rounded-3xl p-7 animate-pulse">
                <div className="h-5 bg-bg-hover rounded w-28 mb-6" />
                <div className="h-12 bg-bg-hover rounded w-20 mb-6" />
                <div className="h-2 bg-bg-hover rounded w-full mb-6" />
                <div className="h-10 bg-bg-hover rounded w-full" />
              </div>
            ))
          : pools.map((p: any) => {
              const risk = p.tier || "Stable";
              const style = POOL_STYLES[risk] || POOL_STYLES.Stable;
              const tvl = p.totalDeposits >= 1e6 ? `$${(p.totalDeposits / 1e6).toFixed(2)}M` : `$${(p.totalDeposits / 1e3).toFixed(0)}K`;

              return (
                <motion.div key={p.id} whileHover={{ y: -8, scale: 1.02 }}
                  transition={{ type: "spring", stiffness: 300 }}
                  className="glass rounded-3xl p-7 relative overflow-hidden group cursor-default"
                >
                  <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                    style={{ background: `radial-gradient(circle at 50% 120%, ${style.glow}15, transparent 70%)` }} />

                  <div className="relative">
                    <div className="flex justify-between items-center mb-6">
                      <h3 className="font-display font-semibold text-lg">{p.name}</h3>
                      <span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-lg border"
                        style={{ borderColor: `${style.glow}30`, backgroundColor: `${style.glow}10`, color: style.glow }}>
                        {risk}
                      </span>
                    </div>

                    <div className={`text-5xl font-display font-extrabold mb-1 bg-gradient-to-r ${style.gradient} bg-clip-text text-transparent`}>
                      {p.baseAPY}%
                    </div>
                    <div className="text-[10px] text-muted font-mono tracking-widest uppercase mb-6">Annual Yield</div>

                    <div className="space-y-3 mb-5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-muted">TVL</span>
                        <span className="font-semibold font-mono">{tvl}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted">Utilization</span>
                        <span className="font-semibold font-mono">{p.utilization}%</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted">Borrowed</span>
                        <span className="font-semibold font-mono">${(p.totalBorrowed / 1e3).toFixed(0)}K</span>
                      </div>
                    </div>

                    <div className="h-2 bg-bg-hover rounded-full overflow-hidden mb-6">
                      <motion.div initial={{ width: 0 }} whileInView={{ width: `${p.utilization}%` }}
                        transition={{ duration: 1.2, delay: 0.3 }} viewport={{ once: true }}
                        className={`h-full rounded-full bg-gradient-to-r ${style.gradient}`} />
                    </div>

                    <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                      className={`w-full bg-gradient-to-r ${style.gradient} text-white font-semibold py-3.5 rounded-xl text-sm transition-all`}
                      style={{ boxShadow: `0 10px 30px -10px ${style.glow}40` }}
                    >
                      Deposit USDC
                    </motion.button>
                  </div>
                </motion.div>
              );
            })
        }
      </div>

      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="glass rounded-3xl p-7">
        <h3 className="font-display font-semibold mb-6 text-lg">Your Positions</h3>
        <div className="flex justify-center items-center py-12 text-muted">
          <div className="text-center">
            <div className="text-4xl mb-4 animate-float">💰</div>
            <p className="font-light">No active positions yet. Deposit to start earning.</p>
          </div>
        </div>
      </motion.div>
    </div>
  );
}