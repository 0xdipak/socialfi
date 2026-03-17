"use client";

import { useEffect, useState, useCallback } from "react";
import { useAccount, useSignMessage } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { motion, AnimatePresence } from "framer-motion";
import { api } from "../../services/api";

function formatUsd(n: number): string {
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toLocaleString()}`;
}

type Tab = "overview" | "borrowers" | "lenders" | "admins";

export default function AdminPage() {
  const { address, isConnected } = useAccount();
  const { signMessageAsync } = useSignMessage();

  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [authed, setAuthed] = useState(false);
  const [tab, setTab] = useState<Tab>("overview");
  const [overview, setOverview] = useState<any>(null);
  const [monthlyData, setMonthlyData] = useState<any[]>([]);
  const [poolBreakdown, setPoolBreakdown] = useState<any[]>([]);
  const [borrowers, setBorrowers] = useState<any[]>([]);
  const [lenders, setLenders] = useState<any[]>([]);
  const [admins, setAdmins] = useState<any[]>([]);
  const [balances, setBalances] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [newAdminAddr, setNewAdminAddr] = useState("");
  const [adminMsg, setAdminMsg] = useState("");
  const [error, setError] = useState("");
  const [fundAmount, setFundAmount] = useState("");
  const [funding, setFunding] = useState(false);
  const [fundMsg, setFundMsg] = useState("");
  const [mintAddr, setMintAddr] = useState("");
  const [mintAmount, setMintAmount] = useState("");
  const [minting, setMinting] = useState(false);
  const [mintMsg, setMintMsg] = useState("");

  const hasToken = typeof window !== "undefined" && !!localStorage.getItem("ss_token");

  // Auth check
  useEffect(() => {
    if (!isConnected || !hasToken) { setLoading(false); return; }
    api.adminCheck()
      .then((r) => { setIsAdmin(r.isAdmin); setAuthed(true); })
      .catch(() => setIsAdmin(false))
      .finally(() => setLoading(false));
  }, [isConnected, hasToken]);

  // Load data when admin confirmed
  useEffect(() => {
    if (!isAdmin) return;
    loadTab(tab);
  }, [isAdmin, tab]);

  const loadTab = async (t: Tab) => {
    try {
      if (t === "overview") {
        const [d, b] = await Promise.all([
          api.adminOverview(),
          api.adminBalances().catch(() => null),
        ]);
        setOverview(d.overview);
        setMonthlyData(d.monthlyData || []);
        setPoolBreakdown(d.poolBreakdown || []);
        if (b) setBalances(b);
      } else if (t === "borrowers") {
        const d = await api.adminBorrowers();
        setBorrowers(d.borrowers || []);
      } else if (t === "lenders") {
        const d = await api.adminLenders();
        setLenders(d.lenders || []);
      } else if (t === "admins") {
        const d = await api.adminAdmins();
        setAdmins(d.admins || []);
      }
    } catch (e: any) { setError(e.message); }
  };

  const handleAuth = useCallback(async () => {
    if (!address) return;
    try {
      const message = `Sign in to SocialFi Admin\n\nWallet: ${address}\nTimestamp: ${Date.now()}`;
      const signature = await signMessageAsync({ message });
      await api.authWallet(address, message, signature);
      const r = await api.adminCheck();
      setIsAdmin(r.isAdmin);
      setAuthed(true);
    } catch (e: any) { setError(e.message); }
  }, [address, signMessageAsync]);

  const handleAddAdmin = async () => {
    if (!newAdminAddr) return;
    try {
      await api.adminAddAdmin(newAdminAddr);
      setAdminMsg(`Added ${newAdminAddr.slice(0, 8)}... as admin`);
      setNewAdminAddr("");
      loadTab("admins");
    } catch (e: any) { setAdminMsg(e.message); }
  };

  const handleRemoveAdmin = async (addr: string) => {
    try {
      await api.adminRemoveAdmin(addr);
      loadTab("admins");
    } catch (e: any) { setAdminMsg(e.message); }
  };

  // Not connected
  if (!isConnected) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <div className="text-center">
          <div className="text-5xl mb-5">🔐</div>
          <h2 className="text-2xl font-display font-bold mb-4">Admin Access</h2>
          <p className="text-soft mb-6 font-light">Connect deployer wallet to access admin panel</p>
          <ConnectButton />
        </div>
      </div>
    );
  }

  // Need to sign in
  if (!hasToken && !authed) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <div className="text-center">
          <div className="text-5xl mb-5">🔐</div>
          <h2 className="text-2xl font-display font-bold mb-4">Admin Sign In</h2>
          <p className="text-soft mb-6 font-light">Sign a message to verify admin access</p>
          <button onClick={handleAuth} className="bg-gradient-to-r from-dot-pink to-dot-purple text-white font-semibold px-8 py-4 rounded-2xl">
            Sign Message
          </button>
          {error && <p className="text-danger text-sm mt-4">{error}</p>}
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <div className="relative w-12 h-12"><div className="absolute inset-0 rounded-full border-[3px] border-dot-pink border-t-transparent animate-spin" /></div>
      </div>
    );
  }

  // Not admin
  if (isAdmin === false) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <div className="text-center">
          <div className="text-5xl mb-5">🚫</div>
          <h2 className="text-2xl font-display font-bold mb-4 text-danger">Access Denied</h2>
          <p className="text-soft font-light">Only the deployer wallet or admin addresses can access this page.</p>
          <p className="text-xs text-muted font-mono mt-4">Your wallet: {address?.slice(0, 10)}...</p>
        </div>
      </div>
    );
  }

  const TABS: { key: Tab; label: string; icon: string }[] = [
    { key: "overview", label: "Overview", icon: "📊" },
    { key: "borrowers", label: "Borrowers", icon: "💰" },
    { key: "lenders", label: "Lenders", icon: "🏦" },
    { key: "admins", label: "Admins", icon: "🔑" },
  ];

  // Chart helpers
  const maxMoneyOut = Math.max(...monthlyData.map((m: any) => m.moneyOut), 1);
  const maxMoneyIn = Math.max(...monthlyData.map((m: any) => m.moneyIn), 1);
  const maxChart = Math.max(maxMoneyOut, maxMoneyIn, 1);

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 py-8">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <h1 className="text-2xl md:text-3xl font-display font-bold">Admin Panel</h1>
          <span className="bg-danger/10 text-danger text-[10px] font-mono font-bold px-2.5 py-1 rounded-lg border border-danger/20">ADMIN</span>
        </div>
        <p className="text-sm text-muted font-mono">{address?.slice(0, 10)}...{address?.slice(-6)}</p>
      </motion.div>

      {/* Tabs */}
      <div className="flex gap-1 bg-bg-el/50 rounded-xl p-1 mb-8 overflow-x-auto">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
              tab === t.key ? "bg-dot-pink/15 border border-dot-pink/20 text-white" : "text-soft hover:text-white"
            }`}>
            <span>{t.icon}</span>{t.label}
          </button>
        ))}
      </div>

      {/* ═══ OVERVIEW TAB ═══ */}
      {tab === "overview" && overview && (
        <div className="space-y-6">
          {/* Stat cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: "Total Users", value: overview.totalUsers, icon: "👥", color: "text-white" },
              { label: "Total Creators", value: overview.totalCreators, icon: "🎬", color: "text-dot-pink" },
              { label: "Active Loans", value: overview.activeLoans, icon: "📋", color: "text-success" },
              { label: "Defaulted", value: overview.defaultedLoans, icon: "⚠️", color: "text-danger" },
              { label: "Total Lent Out", value: formatUsd(overview.totalPrincipal), icon: "💸", color: "text-warning" },
              { label: "Total Owed", value: formatUsd(overview.totalOwed), icon: "📈", color: "text-dot-cyan" },
              { label: "Total Repaid", value: formatUsd(overview.totalRepaid), icon: "✅", color: "text-success" },
              { label: "Profit/Loss", value: formatUsd(overview.profitLoss), icon: overview.profitLoss >= 0 ? "📈" : "📉", color: overview.profitLoss >= 0 ? "text-success" : "text-danger" },
            ].map((s, i) => (
              <motion.div key={i} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                className="glass rounded-2xl p-5">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-sm">{s.icon}</span>
                  <span className="text-[10px] text-muted font-mono tracking-widest uppercase">{s.label}</span>
                </div>
                <div className={`text-2xl font-display font-bold ${s.color}`}>{s.value}</div>
              </motion.div>
            ))}
          </div>

          {/* Pool Overview */}
          <div className="glass rounded-2xl p-6">
            <h3 className="font-display font-semibold text-lg mb-5">Lending Pools</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              <div className="bg-bg-el/40 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-2"><span className="text-sm">🏦</span><span className="text-[10px] text-muted font-mono tracking-widest uppercase">Total Pool Deposits</span></div>
                <div className="text-2xl font-display font-bold text-dot-cyan">{formatUsd(overview.totalPoolDeposits)}</div>
              </div>
              <div className="bg-bg-el/40 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-2"><span className="text-sm">👤</span><span className="text-[10px] text-muted font-mono tracking-widest uppercase">Total Lenders</span></div>
                <div className="text-2xl font-display font-bold text-white">{overview.totalLenders}</div>
              </div>
              <div className="bg-bg-el/40 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-2"><span className="text-sm">💎</span><span className="text-[10px] text-muted font-mono tracking-widest uppercase">Yield Paid Out</span></div>
                <div className="text-2xl font-display font-bold text-success">{formatUsd(overview.totalYieldPaid)}</div>
              </div>
              <div className="bg-bg-el/40 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-2"><span className="text-sm">⛓️</span><span className="text-[10px] text-muted font-mono tracking-widest uppercase">On-Chain TVL</span></div>
                <div className="text-2xl font-display font-bold text-dot-purple">{formatUsd(overview.onChainTVL)}</div>
              </div>
            </div>

            {/* Per-pool breakdown */}
            {poolBreakdown && poolBreakdown.length > 0 && (
              <div className="grid grid-cols-3 gap-4">
                {poolBreakdown.map((pool: any, i: number) => {
                  const colors = ["text-success", "text-warning", "text-dot-pink"];
                  const bgColors = ["bg-success/10 border-success/20", "bg-warning/10 border-warning/20", "bg-dot-pink/10 border-dot-pink/20"];
                  const barColors = ["bg-success", "bg-warning", "bg-dot-pink"];
                  const totalPool = overview.totalPoolDeposits || 1;
                  const pct = Math.round((pool.totalDeposited / totalPool) * 100) || 0;
                  return (
                    <div key={i} className={`rounded-xl border p-4 ${bgColors[i]}`}>
                      <div className="flex justify-between items-center mb-3">
                        <span className={`font-display font-bold ${colors[i]}`}>{pool.name} Pool</span>
                        <span className="text-[10px] font-mono text-muted">{pool.lenders} lender{pool.lenders !== 1 ? "s" : ""}</span>
                      </div>
                      <div className="text-xl font-display font-bold mb-1">{formatUsd(pool.totalDeposited)}</div>
                      <div className="text-xs text-muted mb-3">Yield: {formatUsd(pool.totalYield)}</div>
                      <div className="h-1.5 bg-bg-hover/50 rounded-full overflow-hidden">
                        <div className={`h-full rounded-full ${barColors[i]}`} style={{ width: `${pct}%` }} />
                      </div>
                      <div className="text-[9px] text-muted font-mono mt-1">{pct}% of total deposits</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* ═══ Vault Management ═══ */}
          <div className="glass rounded-2xl p-6">
            <h3 className="font-display font-semibold text-lg mb-5">Vault Management</h3>

            {/* On-chain balances */}
            <div className="grid grid-cols-3 gap-4 mb-6">
              <div className="bg-bg-el/40 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-2"><span className="text-sm">🏦</span><span className="text-[10px] text-muted font-mono tracking-widest uppercase">Vault Balance</span></div>
                <div className={`text-2xl font-display font-bold ${(balances?.vaultBalance || 0) < 1000 ? "text-danger" : "text-success"}`}>
                  {formatUsd(balances?.vaultBalance)}
                </div>
                {(balances?.vaultBalance || 0) < 1000 && <p className="text-[10px] text-danger mt-1">⚠️ Low — loans may fail</p>}
              </div>
              <div className="bg-bg-el/40 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-2"><span className="text-sm">🏊</span><span className="text-[10px] text-muted font-mono tracking-widest uppercase">Pool Balance</span></div>
                <div className="text-2xl font-display font-bold text-dot-cyan">{formatUsd(balances?.poolBalance)}</div>
              </div>
              <div className="bg-bg-el/40 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-2"><span className="text-sm">👑</span><span className="text-[10px] text-muted font-mono tracking-widest uppercase">Deployer Balance</span></div>
                <div className="text-2xl font-display font-bold text-white">{formatUsd(balances?.deployerBalance)}</div>
              </div>
            </div>

            {/* Fund Vault */}
            <div className="bg-bg-el/30 rounded-xl p-5 mb-4">
              <h4 className="text-sm font-semibold mb-3">Fund Vault (Mint USDC to Vault)</h4>
              <p className="text-xs text-muted mb-3">The vault needs USDC to disburse loans to borrowers.</p>
              <div className="flex gap-3">
                <input type="number" value={fundAmount} onChange={(e) => setFundAmount(e.target.value)}
                  placeholder="Amount in USD"
                  className="flex-1 bg-bg-el border border-border text-white px-4 py-3 rounded-xl text-sm font-mono outline-none focus:border-dot-pink/50" />
                <button onClick={async () => {
                  const amt = parseFloat(fundAmount);
                  if (!amt || amt <= 0) { setFundMsg("Enter a valid amount"); return; }
                  setFunding(true); setFundMsg("");
                  try {
                    const res = await api.adminFundVault(amt);
                    setFundMsg(`✅ Funded $${amt.toLocaleString()} — Vault balance: $${res.newVaultBalance?.toLocaleString()}`);
                    setFundAmount("");
                    api.adminBalances().then(setBalances).catch(() => {});
                  } catch (e: any) { setFundMsg(`❌ ${e.message}`); }
                  finally { setFunding(false); }
                }} disabled={funding}
                  className="bg-gradient-to-r from-success to-emerald-400 text-white font-semibold px-6 py-3 rounded-xl text-sm disabled:opacity-50">
                  {funding ? "Funding..." : "Fund Vault"}
                </button>
              </div>
              <div className="flex gap-2 mt-2">
  {[
    { label: "25%", pct: 0.25 },
    { label: "50%", pct: 0.5 },
    { label: "Max", pct: 1 },
  ].map((opt) => (
    <button key={opt.label} onClick={() => setFundAmount(String(Math.floor((balances?.deployerBalance || 0) * opt.pct)))}
      className="text-[10px] text-dot-pink font-mono hover:underline">{opt.label}</button>
  ))}
</div>
              {fundMsg && <p className="text-sm mt-3">{fundMsg}</p>}
            </div>

            {/* Mint Test USDC */}
            <div className="bg-bg-el/30 rounded-xl p-5">
              <h4 className="text-sm font-semibold mb-3">Mint Test USDC (TestNet Only)</h4>
              <div className="flex gap-3">
                <input type="text" value={mintAddr} onChange={(e) => setMintAddr(e.target.value)}
                  placeholder="0x... wallet address"
                  className="flex-1 bg-bg-el border border-border text-white px-4 py-3 rounded-xl text-sm font-mono outline-none focus:border-dot-pink/50" />
                <input type="number" value={mintAmount} onChange={(e) => setMintAmount(e.target.value)}
                  placeholder="Amount"
                  className="w-32 bg-bg-el border border-border text-white px-4 py-3 rounded-xl text-sm font-mono outline-none focus:border-dot-pink/50" />
                <button onClick={async () => {
                  if (!mintAddr || !mintAmount) { setMintMsg("Fill both fields"); return; }
                  setMinting(true); setMintMsg("");
                  try {
                    const res = await api.adminMintUSDC(mintAddr, parseFloat(mintAmount));
                    setMintMsg(`✅ Minted $${parseFloat(mintAmount).toLocaleString()} to ${mintAddr.slice(0, 8)}...`);
                    setMintAddr(""); setMintAmount("");
                  } catch (e: any) { setMintMsg(`❌ ${e.message}`); }
                  finally { setMinting(false); }
                }} disabled={minting}
                  className="bg-gradient-to-r from-dot-pink to-dot-purple text-white font-semibold px-6 py-3 rounded-xl text-sm disabled:opacity-50">
                  {minting ? "Minting..." : "Mint"}
                </button>
              </div>
              {mintMsg && <p className="text-sm mt-3">{mintMsg}</p>}
            </div>
          </div>

          {/* Money In / Money Out Chart */}
          <div className="glass rounded-2xl p-6">
            <h3 className="font-display font-semibold text-lg mb-6">Money Flow (12 Months)</h3>
            <div className="flex items-center gap-6 mb-4 text-xs">
              <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-sm bg-danger" /><span className="text-muted">Money Out (Loans)</span></div>
              <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-sm bg-success" /><span className="text-muted">Money In (Repayments)</span></div>
            </div>
            <div className="flex items-end gap-2 h-48">
              {monthlyData.map((m: any, i: number) => {
                const outH = (m.moneyOut / maxChart) * 100;
                const inH = (m.moneyIn / maxChart) * 100;
                return (
                  <div key={i} className="flex-1 flex flex-col items-center gap-1 group">
                    <div className="text-[8px] text-muted opacity-0 group-hover:opacity-100 transition-opacity font-mono text-center">
                      <div className="text-danger">{formatUsd(m.moneyOut)}</div>
                      <div className="text-success">{formatUsd(m.moneyIn)}</div>
                    </div>
                    <div className="w-full flex gap-0.5 items-end" style={{ height: "140px" }}>
                      <div className="flex-1 bg-danger/70 rounded-t-sm min-h-[2px]" style={{ height: `${Math.max(outH, 2)}%` }} />
                      <div className="flex-1 bg-success/70 rounded-t-sm min-h-[2px]" style={{ height: `${Math.max(inH, 2)}%` }} />
                    </div>
                    <span className="text-[8px] text-muted font-mono">{m.month.slice(5)}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Profit/Loss Chart */}
          <div className="glass rounded-2xl p-6">
            <h3 className="font-display font-semibold text-lg mb-6">Cumulative Profit/Loss</h3>
            <div className="flex items-end gap-2 h-36">
              {(() => {
                let cumulative = 0;
                const data = monthlyData.map((m: any) => {
                  cumulative += m.moneyIn - m.moneyOut;
                  return { ...m, cumulative };
                });
                const maxAbs = Math.max(...data.map((d: any) => Math.abs(d.cumulative)), 1);
                return data.map((d: any, i: number) => {
                  const pct = (Math.abs(d.cumulative) / maxAbs) * 100;
                  const positive = d.cumulative >= 0;
                  return (
                    <div key={i} className="flex-1 flex flex-col items-center gap-1 group">
                      <div className="text-[8px] opacity-0 group-hover:opacity-100 transition-opacity font-mono"
                        style={{ color: positive ? "#00E68A" : "#FF3B5C" }}>
                        {positive ? "+" : ""}{formatUsd(d.cumulative)}
                      </div>
                      <div className={`w-full rounded-t-sm min-h-[2px] ${positive ? "bg-success/70" : "bg-danger/70"}`}
                        style={{ height: `${Math.max(pct, 3)}%` }} />
                      <span className="text-[8px] text-muted font-mono">{d.month.slice(5)}</span>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ═══ BORROWERS TAB ═══ */}
      {tab === "borrowers" && (
        <div className="glass rounded-2xl p-4 md:p-6">
          <h3 className="font-display font-semibold text-lg mb-4">All Borrowers ({borrowers.length})</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px]">
              <thead>
                <tr>
                  {["Address", "Channel", "Score", "Principal", "APR", "Owed", "Repaid", "Status", "Date"].map((h) => (
                    <th key={h} className="text-left pb-3 text-[9px] text-muted font-mono tracking-widest uppercase border-b border-border">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {borrowers.map((b: any, i: number) => {
                  const pct = b.totalOwed > 0 ? Math.round((b.totalRepaid / b.totalOwed) * 100) : 0;
                  return (
                    <tr key={i} className="hover:bg-bg-hover/50 transition-colors text-sm">
                      <td className="py-3 font-mono text-dot-pink text-xs">{b.borrowerAddress?.slice(0, 8)}...{b.borrowerAddress?.slice(-4)}</td>
                      <td className="py-3 font-semibold">{b.channelName}</td>
                      <td className="py-3">{b.creatorScore}</td>
                      <td className="py-3 font-semibold">{formatUsd(b.principal)}</td>
                      <td className="py-3 text-soft">{b.interestRate / 100}%</td>
                      <td className="py-3">{formatUsd(b.totalOwed)}</td>
                      <td className="py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-12 h-1.5 bg-bg-hover rounded-full overflow-hidden">
                            <div className="h-full rounded-full bg-gradient-to-r from-dot-pink to-success" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-[9px] text-muted font-mono">{pct}%</span>
                        </div>
                      </td>
                      <td className="py-3">
                        <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-lg border ${
                          b.status === "ACTIVE" ? "bg-success/10 text-success border-success/20"
                          : b.status === "PENDING" ? "bg-warning/10 text-warning border-warning/20"
                          : b.status === "REPAID" ? "bg-dot-pink/10 text-dot-pink border-dot-pink/20"
                          : "bg-danger/10 text-danger border-danger/20"
                        }`}>{b.status}</span>
                      </td>
                      <td className="py-3 text-xs text-muted">{b.createdAt ? new Date(b.createdAt).toLocaleDateString() : "—"}</td>
                    </tr>
                  );
                })}
                {borrowers.length === 0 && (
                  <tr><td colSpan={9} className="py-12 text-center text-muted">No borrowers yet</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═══ LENDERS TAB ═══ */}
      {tab === "lenders" && (
        <div className="glass rounded-2xl p-4 md:p-6">
          <h3 className="font-display font-semibold text-lg mb-4">All Lenders ({lenders.length})</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px]">
              <thead>
                <tr>
                  {["Address", "Pool", "Deposited", "Yield Earned", "Date"].map((h) => (
                    <th key={h} className="text-left pb-3 text-[9px] text-muted font-mono tracking-widest uppercase border-b border-border">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lenders.map((l: any, i: number) => {
                  const poolName = l.poolId === 0 ? "Stable" : l.poolId === 1 ? "Growth" : "Alpha";
                  const poolColor = l.poolId === 0 ? "text-success" : l.poolId === 1 ? "text-warning" : "text-dot-pink";
                  return (
                    <tr key={i} className="hover:bg-bg-hover/50 transition-colors text-sm">
                      <td className="py-3 font-mono text-dot-cyan text-xs">{l.walletAddress?.slice(0, 8)}...{l.walletAddress?.slice(-4)}</td>
                      <td className={`py-3 font-semibold ${poolColor}`}>{poolName}</td>
                      <td className="py-3 font-semibold">{formatUsd(l.deposited)}</td>
                      <td className="py-3 text-success">{formatUsd(l.yieldEarned)}</td>
                      <td className="py-3 text-xs text-muted">{l.createdAt ? new Date(l.createdAt).toLocaleDateString() : "—"}</td>
                    </tr>
                  );
                })}
                {lenders.length === 0 && (
                  <tr><td colSpan={5} className="py-12 text-center text-muted">No lenders yet</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═══ ADMINS TAB ═══ */}
      {tab === "admins" && (
        <div className="space-y-6">
          {/* Add admin */}
          <div className="glass rounded-2xl p-6">
            <h3 className="font-display font-semibold text-lg mb-4">Add Admin</h3>
            <div className="flex gap-3">
              <input type="text" value={newAdminAddr} onChange={(e) => setNewAdminAddr(e.target.value)}
                placeholder="0x... wallet address"
                className="flex-1 bg-bg-el border border-border text-white px-4 py-3 rounded-xl text-sm font-mono outline-none focus:border-dot-pink/50" />
              <button onClick={handleAddAdmin}
                className="bg-gradient-to-r from-dot-pink to-dot-purple text-white font-semibold px-6 py-3 rounded-xl text-sm">
                Add Admin
              </button>
            </div>
            {adminMsg && <p className="text-sm text-dot-pink mt-3">{adminMsg}</p>}
          </div>

          {/* Admin list */}
          <div className="glass rounded-2xl p-6">
            <h3 className="font-display font-semibold text-lg mb-4">Current Admins ({admins.length})</h3>
            <div className="space-y-3">
              {admins.map((a: any, i: number) => (
                <div key={i} className="flex items-center justify-between bg-bg-el/40 rounded-xl p-4">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg ${a.isDeployer ? "bg-dot-pink/10 border border-dot-pink/30" : "bg-dot-purple/10 border border-dot-purple/30"}`}>
                      {a.isDeployer ? "👑" : "🔑"}
                    </div>
                    <div>
                      <div className="font-mono text-sm">{a.walletAddress?.slice(0, 12)}...{a.walletAddress?.slice(-6)}</div>
                      <div className="flex gap-2 mt-1">
                        {a.isDeployer && <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-dot-pink/10 text-dot-pink border border-dot-pink/20">DEPLOYER</span>}
                        <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-dot-purple/10 text-dot-purple border border-dot-purple/20">ADMIN</span>
                      </div>
                    </div>
                  </div>
                  {!a.isDeployer && (
                    <button onClick={() => handleRemoveAdmin(a.walletAddress)}
                      className="text-xs font-medium px-3 py-1.5 rounded-lg border border-danger/30 text-danger hover:bg-danger/10 transition-all">
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}