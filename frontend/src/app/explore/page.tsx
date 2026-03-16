"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { api } from "../../services/api";

const COLORS = ["#E6007A", "#FFB800", "#06B6D4", "#8B5CF6", "#F59E0B", "#00E68A", "#FF3B5C", "#6366F1"];

function formatNumber(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
}

export default function ExplorePage() {
  const [search, setSearch] = useState("");
  const [creators, setCreators] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.creators()
      .then((d) => { setCreators(d.creators || []); setTotal(d.total || 0); })
      .catch(() => setCreators([]))
      .finally(() => setLoading(false));
  }, []);

  const filtered = creators.filter((c) =>
    c.name?.toLowerCase().includes(search.toLowerCase()) ||
    c.niche?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 py-8 md:py-10">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
        className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4 mb-10"
      >
        <div>
          <h1 className="text-2xl md:text-3xl font-display font-bold mb-2">Explore Creators</h1>
          <p className="text-soft font-light text-sm md:text-base">
            {total > 0 ? `${total} eligible creators with active positions` : "Creators who are eligible or have taken loans"}
          </p>
        </div>
        <input type="text" placeholder="Search creators..." value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full sm:w-72 bg-bg-el/60 backdrop-blur-xl border border-border text-white px-5 py-3 rounded-xl text-sm outline-none focus:border-dot-pink/50 transition-all placeholder-muted font-mono"
        />
      </motion.div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array(6).fill(0).map((_, i) => (
            <div key={i} className="glass rounded-2xl p-7 animate-pulse">
              <div className="flex gap-3 mb-6">
                <div className="w-12 h-12 rounded-xl bg-bg-hover" />
                <div><div className="h-4 bg-bg-hover rounded w-24 mb-2" /><div className="h-3 bg-bg-hover rounded w-16" /></div>
              </div>
              <div className="grid grid-cols-3 gap-4">
                {Array(3).fill(0).map((_, j) => <div key={j}><div className="h-2 bg-bg-hover rounded w-12 mb-2" /><div className="h-4 bg-bg-hover rounded w-16" /></div>)}
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex justify-center items-center py-20 text-muted">
          <div className="text-center">
            <div className="text-5xl mb-5">🔍</div>
            <p className="font-light text-lg mb-2">{search ? "No creators match your search" : "No eligible creators yet"}</p>
            <p className="text-sm text-muted">Creators appear here once they connect YouTube and score 60+ or take a loan.</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 stagger">
          {filtered.map((c, i) => {
            const color = COLORS[i % COLORS.length];
            const subs = formatNumber(c.subs ?? 0);
            const rev = c.revenue > 0 ? `$${formatNumber(c.revenue)}/mo` : "—";
            const tier = c.score >= 90 ? "Premium" : c.score >= 75 ? "Standard" : c.score >= 60 ? "Basic" : "—";

            return (
              <motion.div key={i} whileHover={{ y: -6, scale: 1.02 }}
                transition={{ type: "spring", stiffness: 300 }}
                className="glass rounded-2xl p-7 relative overflow-hidden group cursor-default"
              >
                <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                  style={{ background: `radial-gradient(circle at 30% 0%, ${color}10, transparent 60%)` }} />

                <div className="relative">
                  {/* Header */}
                  <div className="flex justify-between items-start mb-5">
                    <div className="flex gap-3 items-center">
                      <div className="w-12 h-12 rounded-xl flex items-center justify-center font-display font-bold text-white text-sm overflow-hidden"
                        style={{ background: `linear-gradient(135deg, ${color}, ${color}80)` }}>
                        {c.thumbnailUrl
                          ? <img src={c.thumbnailUrl} alt="" className="w-full h-full object-cover" />
                          : c.name?.slice(0, 2) || "??"
                        }
                      </div>
                      <div>
                        <div className="font-display font-semibold flex items-center gap-2">
                          {c.name}
                          {c.isVerified && <span className="w-1.5 h-1.5 rounded-full bg-success" title="Verified" />}
                        </div>
                        <div className="text-[10px] text-muted font-mono tracking-wide">{subs} subscribers</div>
                      </div>
                    </div>

                    {/* Score ring */}
                    <div className="relative w-12 h-12">
                      <svg className="w-12 h-12 -rotate-90" viewBox="0 0 48 48">
                        <circle cx="24" cy="24" r="20" fill="none" stroke="#1A1A2E" strokeWidth="3" />
                        <circle cx="24" cy="24" r="20" fill="none" stroke={color} strokeWidth="3" strokeLinecap="round"
                          strokeDasharray={`${(c.score ?? 0) * 1.26} 126`} />
                      </svg>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-xs font-display font-bold">{c.score ?? 0}</span>
                      </div>
                    </div>
                  </div>

                  {/* Badges */}
                  <div className="flex gap-2 mb-4">
                    <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded"
                      style={{ color, background: `${color}12`, border: `1px solid ${color}20` }}>
                      {tier}
                    </span>
                    {c.activeLoans > 0 && (
                      <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-success/10 text-success border border-success/20">
                        {c.activeLoans} ACTIVE LOAN{c.activeLoans > 1 ? "S" : ""}
                      </span>
                    )}
                    {c.nftMinted && (
                      <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-dot-cyan/10 text-dot-cyan border border-dot-cyan/20">
                        NFT
                      </span>
                    )}
                  </div>

                  {/* Stats */}
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <div className="text-[9px] text-muted mb-1 font-mono tracking-widest uppercase">Revenue</div>
                      <div className="text-sm font-semibold text-success">{rev}</div>
                    </div>
                    <div>
                      <div className="text-[9px] text-muted mb-1 font-mono tracking-widest uppercase">Max Loan</div>
                      <div className="text-sm font-semibold">{c.maxLoan > 0 ? `$${formatNumber(c.maxLoan)}` : "—"}</div>
                    </div>
                    <div>
                      <div className="text-[9px] text-muted mb-1 font-mono tracking-widest uppercase">Borrowed</div>
                      <div className="text-sm font-semibold text-dot-pink">
                        {c.totalBorrowed > 0 ? `$${formatNumber(c.totalBorrowed)}` : "—"}
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}