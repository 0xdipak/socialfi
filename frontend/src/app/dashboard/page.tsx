"use client";

import { useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { api } from "../../services/api";
import { useAuth } from "../../providers/AuthProvider";
import { useApproveUSDC, useRepayLoan, useUSDCBalance } from "../../hooks/useContracts";
import { CONTRACTS } from "../../constants/contracts";

function formatNumber(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
}

export default function DashboardPage() {
  const { address, isConnected } = useAccount();
  const { authed, signing } = useAuth();
  const [profile, setProfile] = useState<any>(null);
  const [ytStatus, setYtStatus] = useState<any>(null);
  const [stats, setStats] = useState<any>(null);
  const [loans, setLoans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDisconnect, setShowDisconnect] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [disconnectError, setDisconnectError] = useState("");

  // Repay modal state
  const [repayLoan, setRepayLoan] = useState<any>(null);
  const [repayAmount, setRepayAmount] = useState("");
  const [repayStep, setRepayStep] = useState<"input" | "approving" | "repaying" | "done">("input");
  const [repayError, setRepayError] = useState("");
  const [repayTxHash, setRepayTxHash] = useState("");

  const { approve: approveUSDC } = useApproveUSDC();
  const { repay: repayOnChain } = useRepayLoan();
  const { balance: usdcBalance } = useUSDCBalance(address as `0x${string}`);

  useEffect(() => {
    if (!isConnected || !authed) { setLoading(false); return; }
    loadData();
  }, [isConnected, authed]);

  const loadData = () => {
    Promise.all([
      api.creatorStatus().catch(() => null),
      api.creatorProfile().catch(() => null),
      api.stats().catch(() => null),
      api.getLoans().catch(() => ({ loans: [] })),
    ]).then(([yt, p, s, l]) => {
      setYtStatus(yt); setProfile(p); setStats(s); setLoans(l?.loans || []);
    }).finally(() => setLoading(false));
  };

  const handleDisconnect = async () => {
    setDisconnecting(true); setDisconnectError("");
    try {
      await api.disconnectYouTube();
      setYtStatus({ connected: false }); setProfile(null); setShowDisconnect(false);
    } catch (e: any) { setDisconnectError(e.message); }
    finally { setDisconnecting(false); }
  };

  const openRepayModal = (loan: any) => {
    setRepayLoan(loan);
    const remaining = loan.totalOwed - loan.totalRepaid;
    setRepayAmount(String(Math.min(loan.monthlyPayment, remaining)));
    setRepayStep("input"); setRepayError(""); setRepayTxHash("");
  };

  const handleRepay = async () => {
    const amt = parseFloat(repayAmount);
    if (!amt || amt <= 0) { setRepayError("Enter a valid amount"); return; }
    if (amt > usdcBalance) { setRepayError(`Insufficient USDC (balance: $${usdcBalance.toLocaleString()})`); return; }
    const remaining = repayLoan.totalOwed - repayLoan.totalRepaid;
    if (amt > remaining) { setRepayError(`Max repayment: $${remaining.toLocaleString()}`); return; }

    setRepayError("");
    try {
      // Step 1: Approve USDC to Vault
      setRepayStep("approving");
      await approveUSDC(CONTRACTS.vault, amt);

      // Step 2: Call vault.repay() on-chain
      setRepayStep("repaying");
      const onChainLoanId = repayLoan.onChainLoanId || 1;
      const tx = await repayOnChain(onChainLoanId, amt);
      setRepayTxHash(tx as string);

      // Step 3: Update backend DB with retry
      let saved = false;
      for (let retry = 0; retry < 3; retry++) {
        try {
          await api.repayLoan(repayLoan.id, amt, tx as string);
          saved = true;
          break;
        } catch (e: any) {
          console.warn(`[repay] Backend save attempt ${retry + 1} failed:`, e.message);
          if (retry < 2) await new Promise((r) => setTimeout(r, 1000));
        }
      }

      if (!saved) {
        setRepayError("On-chain repayment succeeded but backend sync failed. Refresh page.");
      }

      setRepayStep("done");
      setTimeout(loadData, 1000);
    } catch (e: any) {
      setRepayError(e?.shortMessage || e?.message || "Transaction failed");
      setRepayStep("input");
    }
  };

  if (!isConnected) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <div className="text-center"><h2 className="text-2xl font-display font-bold mb-4">Connect Wallet</h2><ConnectButton /></div>
      </div>
    );
  }

  if (signing) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <div className="text-center">
          <div className="relative w-12 h-12 mx-auto mb-5"><div className="absolute inset-0 rounded-full border-[3px] border-dot-pink border-t-transparent animate-spin" /></div>
          <h2 className="text-xl font-display font-bold mb-2">Signing In...</h2>
          <p className="text-soft text-sm font-light">Please sign the message in your wallet</p>
        </div>
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-display font-bold mb-4">Sign In Required</h2>
          <p className="text-soft mb-6 font-light">Connect your wallet to access the dashboard.</p>
          <ConnectButton />
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 md:px-6 py-8 md:py-10">
        <div className="h-8 bg-bg-hover rounded w-48 mb-8 animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-7">
          {Array(4).fill(0).map((_, i) => (
            <div key={i} className="glass rounded-2xl p-6 animate-pulse"><div className="h-3 bg-bg-hover rounded w-20 mb-4" /><div className="h-8 bg-bg-hover rounded w-24" /></div>
          ))}
        </div>
      </div>
    );
  }

  const hasActiveLoans = loans.some((l: any) => l.status === "PENDING" || l.status === "ACTIVE");
  const scoreTier = (profile?.creatorScore ?? 0) >= 90 ? "Premium" : (profile?.creatorScore ?? 0) >= 75 ? "Standard" : (profile?.creatorScore ?? 0) >= 60 ? "Basic" : "Ineligible";
  const scoreColor = scoreTier === "Premium" ? "text-success" : scoreTier === "Standard" ? "text-dot-pink" : scoreTier === "Basic" ? "text-warning" : "text-danger";

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 py-8 md:py-10">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-9">
        <h1 className="text-2xl md:text-3xl font-display font-bold mb-1">Dashboard</h1>
        <p className="text-sm text-muted font-mono">USDC Balance: ${usdcBalance.toLocaleString()}</p>
      </motion.div>

      {/* ═══ Connected YouTube Account ═══ */}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="glass rounded-2xl p-7 mb-7">
        <h3 className="font-display font-semibold text-lg mb-5">Connected Accounts</h3>
        {ytStatus?.connected ? (
          <div>
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-center overflow-hidden">
                  {profile?.thumbnailUrl ? <img src={profile.thumbnailUrl} alt="" className="w-full h-full object-cover rounded-xl" /> : <span className="text-2xl">🎬</span>}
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
                className={`text-sm font-medium px-4 py-2 rounded-xl border transition-all ${hasActiveLoans ? "border-border text-muted cursor-not-allowed opacity-50" : "border-danger/30 text-danger hover:bg-danger/10"}`}>
                Disconnect
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
              {[
                { label: "Subscribers", value: formatNumber(profile?.subscribers ?? 0), icon: "👥" },
                { label: "Videos", value: formatNumber(profile?.videoCount ?? 0), icon: "🎥" },
                { label: "Est. Revenue", value: profile?.estimatedRevenue > 0 ? `$${formatNumber(profile.estimatedRevenue)}` : "$0", icon: "💰", color: "text-success" },
                { label: "Creator Score", value: `${profile?.creatorScore ?? 0}/100`, icon: "📊", color: scoreColor },
                { label: "Score Tier", value: scoreTier, icon: "🏆", color: scoreColor },
                { label: "NFT Minted", value: profile?.nftMinted ? "Yes ✓" : "No", icon: "🎨", color: profile?.nftMinted ? "text-success" : "text-muted" },
              ].map((s, i) => (
                <div key={i} className="bg-bg-el/40 rounded-xl p-4">
                  <div className="flex items-center gap-2 mb-2"><span className="text-sm">{s.icon}</span><span className="text-[10px] text-muted font-mono tracking-widest uppercase">{s.label}</span></div>
                  <div className={`text-lg font-display font-bold ${s.color || "text-white"}`}>{s.value}</div>
                </div>
              ))}
            </div>
            {profile?.revenueHistory && profile.revenueHistory.length > 0 && (
              <div className="mt-4 bg-bg-el/30 rounded-xl p-5">
                <div className="flex justify-between items-center mb-4">
                  <div className="text-[10px] text-muted font-mono tracking-widest uppercase">Revenue History</div>
                  <div className="text-sm font-display font-bold text-success">Avg: ${formatNumber(profile.avgMonthlyRevenue || 0)}/mo</div>
                </div>
                <div className="flex items-end gap-2 h-28">
                  {profile.revenueHistory.slice().reverse().map((r: any, i: number) => {
                    const maxRev = Math.max(...profile.revenueHistory.map((x: any) => x.revenue), 1);
                    const height = (r.revenue / maxRev) * 100;
                    const monthStr = new Date(r.month).toLocaleDateString("en", { month: "short" });
                    return (
                      <div key={i} className="flex-1 flex flex-col items-center gap-1.5 group">
                        <div className="text-[9px] text-muted opacity-0 group-hover:opacity-100 transition-opacity font-mono">${formatNumber(r.revenue)}</div>
                        <div className="w-full bg-gradient-to-t from-dot-pink to-dot-purple rounded-t-md hover:opacity-80 transition-all cursor-default min-h-[4px]" style={{ height: `${Math.max(height, 4)}%` }} />
                        <span className="text-[9px] text-muted font-mono">{monthStr}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {profile && (
              <div className="mt-4 bg-bg-el/30 rounded-xl p-4 flex items-center justify-between">
                <div className="flex gap-6">
                  <div><div className="text-[10px] text-muted font-mono mb-1">MAX LOAN</div><div className="text-lg font-display font-bold text-dot-pink">{profile.maxLoanAmount > 0 ? `$${profile.maxLoanAmount.toLocaleString()}` : "N/A"}</div></div>
                  <div><div className="text-[10px] text-muted font-mono mb-1">INTEREST RATE</div><div className="text-lg font-display font-bold">{profile.interestRate > 0 ? `${profile.interestRate / 100}%` : "N/A"}</div></div>
                  <div><div className="text-[10px] text-muted font-mono mb-1">LAST SCORED</div><div className="text-sm font-semibold text-soft">{profile.lastScoredAt ? new Date(profile.lastScoredAt).toLocaleDateString() : "Never"}</div></div>
                </div>
                {profile.maxLoanAmount > 0 && !hasActiveLoans && <Link href="/borrow" className="bg-gradient-to-r from-dot-pink to-dot-purple text-white px-5 py-2.5 rounded-xl text-sm font-semibold">Borrow Now</Link>}
                {hasActiveLoans && <span className="text-[11px] text-warning font-mono px-3 py-2 rounded-lg bg-warning/10 border border-warning/20">Active loan — repay first</span>}
              </div>
            )}
            {hasActiveLoans && <p className="text-[11px] text-muted mt-3 font-mono">⚠️ Disconnect unavailable — repay all active loans first.</p>}
          </div>
        ) : (
          <div className="flex items-center justify-between py-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-xl bg-bg-el border border-border flex items-center justify-center text-2xl opacity-40">🎬</div>
              <div><span className="text-soft font-semibold">No YouTube account connected</span><div className="text-xs text-muted mt-0.5">Connect your channel to get scored</div></div>
            </div>
            <Link href="/borrow" className="bg-gradient-to-r from-dot-pink to-dot-purple text-white px-5 py-2.5 rounded-xl text-sm font-semibold">Connect YouTube</Link>
          </div>
        )}
      </motion.div>

      {/* ═══ Disconnect Modal ═══ */}
      <AnimatePresence>
        {showDisconnect && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center" onClick={() => setShowDisconnect(false)}>
            <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} exit={{ scale: 0.9 }}
              className="glass rounded-3xl p-8 max-w-md w-full mx-4" onClick={(e) => e.stopPropagation()}>
              <div className="text-center">
                <div className="w-16 h-16 rounded-2xl bg-danger/10 border border-danger/30 flex items-center justify-center mx-auto mb-5 text-3xl">⚠️</div>
                <h3 className="text-xl font-display font-bold mb-3">Disconnect YouTube?</h3>
                <p className="text-soft text-sm mb-6">Channel: <strong className="text-white">{ytStatus?.channelName}</strong></p>
                {disconnectError && <div className="bg-danger/10 border border-danger/30 text-danger rounded-xl px-4 py-2 mb-4 text-sm">{disconnectError}</div>}
                <div className="flex gap-3">
                  <button onClick={() => setShowDisconnect(false)} className="flex-1 glass hover:bg-bg-hover text-white font-medium py-3 rounded-xl text-sm">Cancel</button>
                  <button onClick={handleDisconnect} disabled={disconnecting} className="flex-1 bg-danger hover:bg-danger/80 text-white font-semibold py-3 rounded-xl text-sm disabled:opacity-50">
                    {disconnecting ? "..." : "Yes, Disconnect"}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ═══ Repay Modal ═══ */}
      <AnimatePresence>
        {repayLoan && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center"
            onClick={() => { if (repayStep === "input" || repayStep === "done") setRepayLoan(null); }}>
            <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} exit={{ scale: 0.9 }}
              className="glass rounded-3xl p-8 max-w-md w-full mx-4" onClick={(e) => e.stopPropagation()}>

              {repayStep === "input" && (
                <div>
                  <h3 className="text-xl font-display font-bold mb-2">Repay Loan</h3>
                  <p className="text-soft text-sm mb-5">
                    Remaining: <strong className="text-white">${(repayLoan.totalOwed - repayLoan.totalRepaid).toLocaleString()}</strong>
                  </p>

                  <div className="mb-4">
                    <label className="text-xs text-muted font-mono mb-2 block">REPAYMENT AMOUNT (USDC)</label>
                    <input type="number" value={repayAmount} onChange={(e) => setRepayAmount(e.target.value)}
                      className="w-full bg-bg-el border border-border text-white px-4 py-3 rounded-xl text-lg font-display font-bold outline-none focus:border-dot-pink/50"
                      placeholder="0.00" />
                    <div className="flex justify-between mt-2 text-[10px] text-muted font-mono">
                      <span>Balance: ${usdcBalance.toLocaleString()}</span>
                      <div className="flex gap-2">
                        <button onClick={() => setRepayAmount(String(repayLoan.monthlyPayment))} className="text-dot-pink hover:underline">Monthly</button>
                        <button onClick={() => setRepayAmount(String(repayLoan.totalOwed - repayLoan.totalRepaid))} className="text-dot-pink hover:underline">Full</button>
                      </div>
                    </div>
                  </div>

                  {repayError && <div className="bg-danger/10 border border-danger/30 text-danger rounded-xl px-4 py-2 mb-4 text-sm">{repayError}</div>}

                  <div className="flex gap-3">
                    <button onClick={() => setRepayLoan(null)} className="flex-1 glass hover:bg-bg-hover text-white font-medium py-3 rounded-xl text-sm">Cancel</button>
                    <button onClick={handleRepay} className="flex-1 bg-gradient-to-r from-dot-pink to-dot-purple text-white font-semibold py-3 rounded-xl text-sm">
                      Repay ${parseFloat(repayAmount || "0").toLocaleString()}
                    </button>
                  </div>
                </div>
              )}

              {repayStep === "approving" && (
                <div className="text-center py-6">
                  <div className="relative w-16 h-16 mx-auto mb-5">
                    <div className="absolute inset-0 rounded-full border-[3px] border-warning border-t-transparent animate-spin" />
                  </div>
                  <h3 className="text-lg font-display font-semibold mb-2">Approve USDC</h3>
                  <p className="text-soft text-sm">Confirm in your wallet</p>
                </div>
              )}

              {repayStep === "repaying" && (
                <div className="text-center py-6">
                  <div className="relative w-16 h-16 mx-auto mb-5">
                    <div className="absolute inset-0 rounded-full border-[3px] border-dot-pink border-t-transparent animate-spin" />
                  </div>
                  <h3 className="text-lg font-display font-semibold mb-2">Repaying On-Chain...</h3>
                  <p className="text-soft text-sm">Confirm in your wallet</p>
                </div>
              )}

              {repayStep === "done" && (
                <div className="text-center py-6">
                  <div className="w-16 h-16 rounded-full bg-success/10 border-2 border-success flex items-center justify-center mx-auto mb-5 text-3xl">✓</div>
                  <h3 className="text-lg font-display font-bold mb-2">Repayment Successful!</h3>
                  <p className="text-soft text-sm mb-4">${parseFloat(repayAmount).toLocaleString()} USDC repaid</p>
                  {repayTxHash && (
                    <a href={`https://blockscout-testnet.polkadot.io/tx/${repayTxHash}`} target="_blank" rel="noopener"
                      className="text-dot-pink text-xs font-mono hover:underline">{String(repayTxHash).slice(0, 16)}... ↗</a>
                  )}
                  <button onClick={() => setRepayLoan(null)} className="block w-full mt-5 glass hover:bg-bg-hover text-white font-medium py-3 rounded-xl text-sm">Close</button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ═══ Protocol Stats ═══ */}
      {stats && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="glass rounded-2xl p-7 mb-7">
          <h3 className="font-display font-semibold text-lg mb-5">Protocol Stats</h3>
          <div className="grid grid-cols-4 gap-6">
            {[
              { label: "TVL", value: stats.tvl > 0 ? `$${stats.tvl.toLocaleString()}` : "$0" },
              { label: "Total Loans", value: String(stats.totalLoans) },
              { label: "Total Repaid", value: stats.totalRepaid > 0 ? `$${stats.totalRepaid.toLocaleString()}` : "$0" },
              { label: "Active Loans", value: String(stats.activeLoans) },
            ].map((s, i) => (
              <div key={i}><div className="text-[10px] text-muted font-mono tracking-widest uppercase mb-1">{s.label}</div><div className="text-xl font-display font-bold">{s.value}</div></div>
            ))}
          </div>
        </motion.div>
      )}

      {/* ═══ Loans with Repay Button ═══ */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-2xl p-4 md:p-7">
        <h3 className="font-display font-semibold mb-6 text-lg">Your Loans</h3>
        {loans.length === 0 ? (
          <div className="flex justify-center items-center py-12 text-muted">
            <div className="text-center"><div className="text-4xl mb-4 animate-float">📋</div><p className="font-light">No loans yet.</p></div>
          </div>
        ) : (
          <div className="overflow-x-auto -mx-4 md:mx-0">
          <table className="w-full min-w-[600px]">
            <thead>
              <tr>
                {["Loan ID", "Amount", "APR", "Status", "Repaid", "Action"].map((h) => (
                  <th key={h} className="text-left pb-4 text-[10px] text-muted font-mono tracking-widest uppercase border-b border-border">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loans.map((l: any, i: number) => {
                const pct = l.totalOwed > 0 ? Math.round((l.totalRepaid / l.totalOwed) * 100) : 0;
                const canRepay = l.status === "ACTIVE" || l.status === "PENDING";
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
                    <td className="py-4">
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-1.5 bg-bg-hover rounded-full overflow-hidden">
                          <div className="h-full rounded-full bg-gradient-to-r from-dot-pink to-success" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="text-[10px] text-muted font-mono">{pct}%</span>
                      </div>
                    </td>
                    <td className="py-4">
                      {canRepay ? (
                        <button onClick={() => openRepayModal(l)}
                          className="text-[11px] font-semibold px-3 py-1.5 rounded-lg bg-success/10 text-success border border-success/20 hover:bg-success/20 transition-all">
                          Repay
                        </button>
                      ) : (
                        <span className="text-[11px] text-muted">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        )}
      </motion.div>
    </div>
  );
}