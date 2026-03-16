"use client";

import { useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { api } from "../../services/api";

function formatNumber(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
}

export default function DashboardPage() {
  const { isConnected } = useAccount();
  const [profile, setProfile] = useState<any>(null);
  const [ytStatus, setYtStatus] = useState<any>(null);
  const [stats, setStats] = useState<any>(null);
  const [loans, setLoans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDisconnect, setShowDisconnect] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [disconnectError, setDisconnectError] = useState("");

  const hasToken = typeof window !== "undefined" && !!localStorage.getItem("ss_token");

  useEffect(() => {
    if (!isConnected || !hasToken) { setLoading(false); return; }
    Promise.all([
      api.creatorStatus().catch(() => null),
      api.creatorProfile().catch(() => null),
      api.stats().catch(() => null),
      api.getLoans().catch(() => ({ loans: [] })),
    ]).then(([yt, p, s, l]) => {
      setYtStatus(yt);
      setProfile(p);
      setStats(s);
      setLoans(l?.loans || []);
    }).finally(() => setLoading(false));
  }, [isConnected, hasToken]);

  const handleDisconnect = async () => {
    setDisconnecting(true);
    setDisconnectError("");
    try {
      await api.disconnectYouTube();
      setYtStatus({ connected: false });
      setProfile(null);
      setShowDisconnect(false);
    } catch (e: any) {
      setDisconnectError(e.message);
    } finally {
      setDisconnecting(false);
    }
  };

  if (!isConnected) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <div className="text-center"><h2 className="text-2xl font-display font-bold mb-4">Connect Wallet</h2><ConnectButton /></div>
      </div>
    );
  }

  if (!hasToken) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-display font-bold mb-4">Sign In Required</h2>
          <p className="text-soft mb-6 font-light">Go to the Borrow page to sign in first.</p>
          <Link href="/borrow" className="bg-gradient-to-r from-dot-pink to-dot-purple text-white px-6 py-3 rounded-xl text-sm font-semibold">
            Go to Borrow
          </Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-6 py-10">
        <div className="h-8 bg-bg-hover rounded w-48 mb-8 animate-pulse" />
        <div className="grid grid-cols-4 gap-4 mb-7">
          {Array(4).fill(0).map((_, i) => (
            <div key={i} className="glass rounded-2xl p-6 animate-pulse">
              <div className="h-3 bg-bg-hover rounded w-20 mb-4" />
              <div className="h-8 bg-bg-hover rounded w-24" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const hasActiveLoans = loans.some((l: any) => l.status === "PENDING" || l.status === "ACTIVE");
  const scoreTier = (profile?.creatorScore ?? 0) >= 90 ? "Premium" : (profile?.creatorScore ?? 0) >= 75 ? "Standard" : (profile?.creatorScore ?? 0) >= 60 ? "Basic" : "Ineligible";
  const scoreColor = scoreTier === "Premium" ? "text-success" : scoreTier === "Standard" ? "text-dot-pink" : scoreTier === "Basic" ? "text-warning" : "text-danger";

  return (
    <div className="max-w-7xl mx-auto px-6 py-10">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-9">
        <h1 className="text-3xl font-display font-bold mb-3">Dashboard</h1>
      </motion.div>

      {/* ═══ Connected YouTube Account ═══ */}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="glass rounded-2xl p-7 mb-7">
        <h3 className="font-display font-semibold text-lg mb-5">Connected Accounts</h3>

        {ytStatus?.connected ? (
          <div>
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-center overflow-hidden">
                  {profile?.thumbnailUrl ? (
                    <img src={profile.thumbnailUrl} alt="" className="w-full h-full object-cover rounded-xl" />
                  ) : (
                    <span className="text-2xl">🎬</span>
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-display font-semibold text-lg">{ytStatus.channelName}</span>
                    <span className="bg-red-500/10 text-red-400 text-[10px] font-mono font-bold px-2 py-0.5 rounded border border-red-500/20">YouTube</span>
                    {ytStatus.isVerified && (
                      <span className="bg-success/10 text-success text-[10px] font-mono font-bold px-2 py-0.5 rounded border border-success/20 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-success" /> Verified
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-muted">Channel ID: {ytStatus.channelId}</div>
                </div>
              </div>

              <button onClick={() => setShowDisconnect(true)} disabled={hasActiveLoans}
                className={`text-sm font-medium px-4 py-2 rounded-xl border transition-all ${
                  hasActiveLoans ? "border-border text-muted cursor-not-allowed opacity-50" : "border-danger/30 text-danger hover:bg-danger/10"
                }`}
                title={hasActiveLoans ? "Cannot disconnect while loans are active" : "Disconnect YouTube"}>
                Disconnect
              </button>
            </div>

            {/* Channel stats grid */}
            <div className="grid grid-cols-6 gap-4">
              {[
                { label: "Subscribers", value: formatNumber(profile?.subscribers ?? ytStatus.subscribers ?? 0), icon: "👥" },
                { label: "Videos", value: formatNumber(profile?.videoCount ?? 0), icon: "🎥" },
                { label: "Est. Revenue", value: profile?.estimatedRevenue > 0 ? `$${formatNumber(profile.estimatedRevenue)}` : "$0", icon: "💰", color: "text-success" },
                { label: "Creator Score", value: `${profile?.creatorScore ?? 0}/100`, icon: "📊", color: scoreColor },
                { label: "Score Tier", value: scoreTier, icon: "🏆", color: scoreColor },
                { label: "NFT Minted", value: profile?.nftMinted ? "Yes ✓" : "No", icon: "🎨", color: profile?.nftMinted ? "text-success" : "text-muted" },
              ].map((s, i) => (
                <div key={i} className="bg-bg-el/40 rounded-xl p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-sm">{s.icon}</span>
                    <span className="text-[10px] text-muted font-mono tracking-widest uppercase">{s.label}</span>
                  </div>
                  <div className={`text-lg font-display font-bold ${s.color || "text-white"}`}>{s.value}</div>
                </div>
              ))}
            </div>

            {/* Revenue history chart */}
            {profile?.revenueHistory && profile.revenueHistory.length > 0 && (
              <div className="mt-4 bg-bg-el/30 rounded-xl p-5">
                <div className="flex justify-between items-center mb-4">
                  <div className="text-[10px] text-muted font-mono tracking-widest uppercase">Revenue History</div>
                  <div className="text-sm font-display font-bold text-success">
                    Avg: ${formatNumber(profile.avgMonthlyRevenue || 0)}/mo
                  </div>
                </div>
                <div className="flex items-end gap-2 h-28">
                  {profile.revenueHistory.slice().reverse().map((r: any, i: number) => {
                    const maxRev = Math.max(...profile.revenueHistory.map((x: any) => x.revenue), 1);
                    const height = (r.revenue / maxRev) * 100;
                    const monthStr = new Date(r.month).toLocaleDateString("en", { month: "short" });
                    return (
                      <div key={i} className="flex-1 flex flex-col items-center gap-1.5 group">
                        <div className="text-[9px] text-muted opacity-0 group-hover:opacity-100 transition-opacity font-mono">
                          ${formatNumber(r.revenue)}
                        </div>
                        <div
                          className="w-full bg-gradient-to-t from-dot-pink to-dot-purple rounded-t-md hover:opacity-80 transition-all cursor-default min-h-[4px]"
                          style={{ height: `${Math.max(height, 4)}%` }}
                        />
                        <span className="text-[9px] text-muted font-mono">{monthStr}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Loan eligibility summary */}
            {profile && (
              <div className="mt-4 bg-bg-el/30 rounded-xl p-4 flex items-center justify-between">
                <div className="flex gap-6">
                  <div>
                    <div className="text-[10px] text-muted font-mono mb-1">MAX LOAN AMOUNT</div>
                    <div className="text-lg font-display font-bold text-dot-pink">
                      {profile.maxLoanAmount > 0 ? `$${profile.maxLoanAmount.toLocaleString()}` : "Not eligible"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-muted font-mono mb-1">INTEREST RATE</div>
                    <div className="text-lg font-display font-bold">
                      {profile.interestRate > 0 ? `${profile.interestRate / 100}% APR` : "N/A"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-muted font-mono mb-1">LAST SCORED</div>
                    <div className="text-sm font-semibold text-soft">
                      {profile.lastScoredAt ? new Date(profile.lastScoredAt).toLocaleDateString() : "Never"}
                    </div>
                  </div>
                </div>
                {profile.maxLoanAmount > 0 && (
                  <Link href="/borrow" className="bg-gradient-to-r from-dot-pink to-dot-purple text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition-all hover:-translate-y-0.5">
                    Borrow Now
                  </Link>
                )}
              </div>
            )}

            {hasActiveLoans && (
              <p className="text-[11px] text-muted mt-3 font-mono">
                ⚠️ Disconnect unavailable — repay all active loans first.
              </p>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-between py-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-xl bg-bg-el border border-border flex items-center justify-center text-2xl opacity-40">🎬</div>
              <div>
                <span className="text-soft font-semibold">No YouTube account connected</span>
                <div className="text-xs text-muted mt-0.5">Connect your channel to get scored and borrow</div>
              </div>
            </div>
            <Link href="/borrow" className="bg-gradient-to-r from-dot-pink to-dot-purple text-white px-5 py-2.5 rounded-xl text-sm font-semibold">
              Connect YouTube
            </Link>
          </div>
        )}
      </motion.div>

      {/* ═══ Disconnect Modal ═══ */}
      <AnimatePresence>
        {showDisconnect && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center"
            onClick={() => setShowDisconnect(false)}>
            <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} exit={{ scale: 0.9 }}
              className="glass rounded-3xl p-8 max-w-md w-full mx-4" onClick={(e) => e.stopPropagation()}>
              <div className="text-center">
                <div className="w-16 h-16 rounded-2xl bg-danger/10 border border-danger/30 flex items-center justify-center mx-auto mb-5 text-3xl">⚠️</div>
                <h3 className="text-xl font-display font-bold mb-3">Disconnect YouTube?</h3>
                <p className="text-soft text-sm mb-2">This will remove your channel data, score, and loan eligibility.</p>
                <p className="text-soft text-sm mb-6">Channel: <strong className="text-white">{ytStatus?.channelName}</strong></p>
                {disconnectError && (
                  <div className="bg-danger/10 border border-danger/30 text-danger rounded-xl px-4 py-2 mb-4 text-sm">{disconnectError}</div>
                )}
                <div className="flex gap-3">
                  <button onClick={() => setShowDisconnect(false)} className="flex-1 glass hover:bg-bg-hover text-white font-medium py-3 rounded-xl text-sm">Cancel</button>
                  <button onClick={handleDisconnect} disabled={disconnecting}
                    className="flex-1 bg-danger hover:bg-danger/80 text-white font-semibold py-3 rounded-xl text-sm disabled:opacity-50">
                    {disconnecting ? "Disconnecting..." : "Yes, Disconnect"}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ═══ Protocol Stats ═══ */}
      {stats && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="glass rounded-2xl p-7 mb-7">
          <h3 className="font-display font-semibold text-lg mb-5">Protocol Stats (On-Chain)</h3>
          <div className="grid grid-cols-4 gap-6">
            {[
              { label: "TVL", value: stats.tvl > 0 ? `$${stats.tvl.toLocaleString()}` : "$0" },
              { label: "Total Loans", value: String(stats.totalLoans) },
              { label: "Total Repaid", value: stats.totalRepaid > 0 ? `$${stats.totalRepaid.toLocaleString()}` : "$0" },
              { label: "Active Loans", value: String(stats.activeLoans) },
            ].map((s, i) => (
              <div key={i}>
                <div className="text-[10px] text-muted font-mono tracking-widest uppercase mb-1">{s.label}</div>
                <div className="text-xl font-display font-bold">{s.value}</div>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* ═══ Loans ═══ */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-2xl p-7">
        <h3 className="font-display font-semibold mb-6 text-lg">Your Loans</h3>
        {loans.length === 0 ? (
          <div className="flex justify-center items-center py-12 text-muted">
            <div className="text-center">
              <div className="text-4xl mb-4 animate-float">📋</div>
              <p className="font-light">No loans yet.</p>
            </div>
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                {["Loan ID", "Amount", "APR", "Status", "Term", "Repaid"].map((h) => (
                  <th key={h} className="text-left pb-4 text-[10px] text-muted font-mono tracking-widest uppercase border-b border-border">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loans.map((l: any, i: number) => {
                const pct = l.totalOwed > 0 ? Math.round((l.totalRepaid / l.totalOwed) * 100) : 0;
                return (
                  <tr key={i} className="hover:bg-bg-hover/50 transition-colors">
                    <td className="py-4 text-sm font-mono text-dot-pink">{l.id?.slice(0, 10)}...</td>
                    <td className="py-4 text-sm font-semibold">${l.principal?.toLocaleString()}</td>
                    <td className="py-4 text-sm text-soft">{l.interestRate ? `${l.interestRate / 100}%` : "—"}</td>
                    <td className="py-4">
                      <span className={`text-[10px] font-mono font-bold px-2.5 py-1 rounded-lg border ${
                        l.status === "ACTIVE" ? "bg-success/10 text-success border-success/20"
                        : l.status === "PENDING" ? "bg-warning/10 text-warning border-warning/20"
                        : l.status === "REPAID" ? "bg-dot-pink/10 text-dot-pink border-dot-pink/20"
                        : "bg-danger/10 text-danger border-danger/20"
                      }`}>{l.status}</span>
                    </td>
                    <td className="py-4 text-sm text-soft">{l.termMonths} mo</td>
                    <td className="py-4">
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-1.5 bg-bg-hover rounded-full overflow-hidden">
                          <div className="h-full rounded-full bg-gradient-to-r from-dot-pink to-success" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="text-[10px] text-muted font-mono">{pct}%</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </motion.div>
    </div>
  );
}