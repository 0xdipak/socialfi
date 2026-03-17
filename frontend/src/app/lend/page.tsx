"use client";

import { useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { motion, AnimatePresence } from "framer-motion";
import { api } from "../../services/api";
import { useAuth } from "../../providers/AuthProvider";
import { useApproveUSDC, useDepositPool, useWithdrawPool, useUSDCBalance } from "../../hooks/useContracts";
import { CONTRACTS } from "../../constants/contracts";

const POOL_STYLES: Record<string, { gradient: string; glow: string; color: string }> = {
  Stable: { gradient: "from-success to-emerald-400", glow: "#00E68A", color: "text-success" },
  Growth: { gradient: "from-warning to-orange-400", glow: "#FFB800", color: "text-warning" },
  Alpha:  { gradient: "from-dot-pink to-dot-purple", glow: "#E6007A", color: "text-dot-pink" },
};

function formatUsd(n: number | undefined | null): string {
  if (!n && n !== 0) return "$0";
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toLocaleString()}`;
}

export default function LendPage() {
  const { address, isConnected } = useAccount();
  const { authed, signing } = useAuth();
  const [pools, setPools] = useState<any[]>([]);
  const [positions, setPositions] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [depositPool, setDepositPool] = useState<any>(null);
  const [depositAmount, setDepositAmount] = useState("");
  const [depositStep, setDepositStep] = useState<"input" | "approving" | "depositing" | "saving" | "done">("input");
  const [depositError, setDepositError] = useState("");
  const [depositTxHash, setDepositTxHash] = useState("");

  const [withdrawPool, setWithdrawPool] = useState<any>(null);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawStep, setWithdrawStep] = useState<"input" | "withdrawing" | "done">("input");
  const [withdrawError, setWithdrawError] = useState("");

  const { approve: approveUSDC } = useApproveUSDC();
  const { deposit: depositOnChain } = useDepositPool();
  const { withdraw: withdrawOnChain } = useWithdrawPool();
  const { balance: usdcBalance } = useUSDCBalance(address as `0x${string}`);

  // Load data when authed changes
  useEffect(() => {
    loadData();
  }, [isConnected, authed]);

  const loadData = () => {
    const promises: Promise<any>[] = [
      api.getPools().catch(() => ({ pools: [] })),
      api.stats().catch(() => null),
    ];
    if (authed) {
      promises.push(api.poolPositions().catch(() => ({ positions: [] })));
    }
    Promise.all(promises).then(([poolsRes, statsRes, posRes]) => {
      setPools(poolsRes.pools || []);
      setStats(statsRes);
      if (posRes) setPositions(posRes.positions || []);
    }).finally(() => setLoading(false));
  };

  const openDeposit = (pool: any) => {
    setDepositPool(pool);
    setDepositAmount("");
    setDepositTxHash("");
    setDepositError("");
    setDepositStep("input");
  };

  const handleDeposit = async () => {
    const amt = parseFloat(depositAmount);
    if (!amt || amt <= 0) { setDepositError("Enter a valid amount"); return; }
    if (amt > usdcBalance) { setDepositError(`Insufficient USDC (balance: ${formatUsd(usdcBalance)})`); return; }
    if (!authed) { setDepositError("Please connect wallet first — sign the message prompt"); return; }

    setDepositError("");
    try {
      // Step 1: Approve
      setDepositStep("approving");
      await approveUSDC(CONTRACTS.pool, amt);

      // Step 2: Deposit on-chain
      setDepositStep("depositing");
      const tx = await depositOnChain(depositPool.id, amt);
      setDepositTxHash(tx as string);

      // Step 3: Save to backend (with retry)
      setDepositStep("saving");
      let saved = false;
      for (let retry = 0; retry < 3; retry++) {
        try {
          await api.poolDeposit(depositPool.id, amt, tx as string);
          saved = true;
          break;
        } catch (e: any) {
          console.warn(`[lend] Backend save attempt ${retry + 1} failed:`, e.message);
          if (retry < 2) await new Promise((r) => setTimeout(r, 1000));
        }
      }

      if (!saved) {
        setDepositError("On-chain deposit succeeded but backend sync failed. Funds are safe — refresh or contact support.");
      }

      setDepositStep("done");
      loadData();
    } catch (e: any) {
      setDepositError(e?.shortMessage || e?.message || "Transaction failed");
      setDepositStep("input");
    }
  };

  const handleWithdraw = async () => {
    const amt = parseFloat(withdrawAmount);
    const pos = positions.find((p: any) => p.poolId === withdrawPool?.id);
    const maxWithdrawable = pos ? (pos.deposited + (pos.yieldEarned || 0)) : 0;
    if (!amt || amt <= 0) { setWithdrawError("Enter a valid amount"); return; }
    if (amt > maxWithdrawable) { setWithdrawError(`Max withdrawable: ${formatUsd(maxWithdrawable)}`); return; }

    setWithdrawError("");
    try {
      setWithdrawStep("withdrawing");
      const tx = await withdrawOnChain(withdrawPool.id, amt);
      await api.poolWithdraw(withdrawPool.id, amt, tx as string).catch(() => {});
      setWithdrawStep("done");
      loadData();
    } catch (e: any) {
      setWithdrawError(e?.shortMessage || e?.message || "Transaction failed");
      setWithdrawStep("input");
    }
  };

  const getPosition = (poolId: number) => positions.find((p: any) => p.poolId === poolId);

  // Not connected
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

  // Signing in progress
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

  return (
    <div className="max-w-5xl mx-auto px-4 md:px-6 py-8 md:py-10">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-2xl md:text-3xl font-display font-bold mb-1">Earn by Lending</h1>
        <p className="text-soft mb-2 font-light">Deposit stablecoins into risk-tiered pools. Earn yield from creator loan interest.</p>
        <p className="text-sm text-muted font-mono mb-6">USDC Balance: {formatUsd(usdcBalance)}</p>
      </motion.div>

      {/* Protocol Summary */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
          {[
            { label: "Total Deposits", value: formatUsd(stats.totalDeposits), icon: "🏦", color: "text-dot-cyan" },
            { label: "Available for Loans", value: formatUsd(stats.availableForLoans), icon: "💰", color: "text-success" },
            { label: "Currently Borrowed", value: formatUsd(stats.totalBorrowed), icon: "📋", color: "text-warning" },
            { label: "Active Loans", value: String(stats.activeLoans + (stats.pendingLoans || 0)), icon: "🔥", color: "text-dot-pink" },
          ].map((s, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
              className="glass rounded-xl p-4">
              <div className="flex items-center gap-2 mb-1.5">
                <span className="text-xs">{s.icon}</span>
                <span className="text-[9px] text-muted font-mono tracking-widest uppercase">{s.label}</span>
              </div>
              <div className={`text-xl font-display font-bold ${s.color}`}>{s.value}</div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Your Positions */}
      {positions.length > 0 && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="glass rounded-2xl p-5 md:p-7 mb-8">
          <h3 className="font-display font-semibold text-lg mb-5">Your Positions</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {positions.map((pos: any) => {
              const poolDef = pools.find((p: any) => p.id === pos.poolId);
              const tier = poolDef?.tier || "Stable";
              const style = POOL_STYLES[tier] || POOL_STYLES.Stable;
              const apy = poolDef?.baseAPY || pos.apy || 0;
              const annualReturn = pos.deposited * (apy / 100);
              const monthlyReturn = annualReturn / 12;

              return (
                <div key={pos.poolId} className="bg-bg-el/40 rounded-xl p-5 border border-border/40">
                  <div className="flex justify-between items-center mb-4">
                    <span className={`font-display font-bold ${style.color}`}>{pos.poolName || poolDef?.name || `Pool ${pos.poolId}`}</span>
                    <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded"
                      style={{ color: style.glow, background: `${style.glow}12`, border: `1px solid ${style.glow}20` }}>
                      {apy}% APY
                    </span>
                  </div>

                  <div className="space-y-3 mb-4">
                    <div>
                      <div className="text-[9px] text-muted font-mono tracking-widest uppercase mb-1">DEPOSITED</div>
                      <div className="text-2xl font-display font-bold">{formatUsd(pos.deposited)}</div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <div className="text-[9px] text-muted font-mono tracking-widest uppercase mb-1">YIELD EARNED</div>
                        <div className="text-sm font-semibold text-success">{formatUsd(pos.yieldEarned)}</div>
                      </div>
                      <div>
                        <div className="text-[9px] text-muted font-mono tracking-widest uppercase mb-1">WITHDRAWABLE</div>
                        <div className="text-sm font-semibold text-dot-pink">{formatUsd((pos.withdrawable || pos.deposited + (pos.yieldEarned || 0)))}</div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <div className="text-[9px] text-muted font-mono tracking-widest uppercase mb-1">EST. MONTHLY</div>
                        <div className="text-sm font-semibold text-dot-cyan">{formatUsd(monthlyReturn)}</div>
                      </div>
                      <div>
                        <div className="text-[9px] text-muted font-mono tracking-widest uppercase mb-1">EST. ANNUAL</div>
                        <div className="text-sm font-semibold" style={{ color: style.glow }}>{formatUsd(annualReturn)}</div>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button onClick={() => openDeposit(poolDef)}
                      className={`flex-1 bg-gradient-to-r ${style.gradient} text-white font-semibold py-2.5 rounded-lg text-xs`}>
                      + Deposit
                    </button>
                    <button onClick={() => {
                      setWithdrawPool(poolDef); setWithdrawAmount(""); setWithdrawStep("input"); setWithdrawError("");
                    }} className="flex-1 glass hover:bg-bg-hover text-white font-medium py-2.5 rounded-lg text-xs border border-border">
                      Withdraw
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* Pool Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 mb-12 stagger">
        {loading
          ? Array(3).fill(0).map((_, i) => (
              <div key={i} className="glass rounded-3xl p-7 animate-pulse">
                <div className="h-5 bg-bg-hover rounded w-28 mb-6" />
                <div className="h-12 bg-bg-hover rounded w-20 mb-6" />
                <div className="h-10 bg-bg-hover rounded w-full" />
              </div>
            ))
          : pools.map((p: any) => {
              const tier = p.tier || "Stable";
              const style = POOL_STYLES[tier] || POOL_STYLES.Stable;
              const pos = getPosition(p.id);
              const hasPosition = pos && pos.deposited > 0;

              return (
                <motion.div key={p.id} whileHover={{ y: -8, scale: 1.02 }}
                  transition={{ type: "spring", stiffness: 300 }}
                  className="glass rounded-3xl p-7 relative overflow-hidden group cursor-default">
                  <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                    style={{ background: `radial-gradient(circle at 50% 120%, ${style.glow}15, transparent 70%)` }} />
                  <div className="relative">
                    <div className="flex justify-between items-center mb-6">
                      <h3 className="font-display font-semibold text-lg">{p.name}</h3>
                      <div className="flex gap-2 items-center">
                        {hasPosition && <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-success/10 text-success border border-success/20">ACTIVE</span>}
                        <span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-lg border"
                          style={{ borderColor: `${style.glow}30`, backgroundColor: `${style.glow}10`, color: style.glow }}>{tier}</span>
                      </div>
                    </div>
                    <div className={`text-5xl font-display font-extrabold mb-1 bg-gradient-to-r ${style.gradient} bg-clip-text text-transparent`}>{p.baseAPY}%</div>
                    <div className="text-[10px] text-muted font-mono tracking-widest uppercase mb-6">Annual Yield</div>
                    <div className="space-y-3 mb-5 text-xs">
                      <div className="flex justify-between"><span className="text-muted">TVL</span><span className="font-semibold font-mono">{formatUsd(p.totalDeposits)}</span></div>
                      <div className="flex justify-between"><span className="text-muted">Utilization</span><span className="font-semibold font-mono">{p.utilization || 0}%</span></div>
                      <div className="flex justify-between"><span className="text-muted">Lenders</span><span className="font-semibold font-mono">{p.lenders || 0}</span></div>
                      {hasPosition && (
                        <div className="flex justify-between border-t border-border/40 pt-2">
                          <span className="text-success">Your Deposit</span>
                          <span className="font-semibold font-mono text-success">{formatUsd(pos.deposited)}</span>
                        </div>
                      )}
                    </div>
                    <div className="h-2 bg-bg-hover rounded-full overflow-hidden mb-6">
                      <motion.div initial={{ width: 0 }} whileInView={{ width: `${p.utilization || 0}%` }}
                        transition={{ duration: 1.2, delay: 0.3 }} viewport={{ once: true }}
                        className={`h-full rounded-full bg-gradient-to-r ${style.gradient}`} />
                    </div>
                    <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                      onClick={() => openDeposit(p)}
                      className={`w-full bg-gradient-to-r ${style.gradient} text-white font-semibold py-3.5 rounded-xl text-sm transition-all`}
                      style={{ boxShadow: `0 10px 30px -10px ${style.glow}40` }}>
                      {hasPosition ? "Deposit More" : "Deposit USDC"}
                    </motion.button>
                  </div>
                </motion.div>
              );
            })
        }
      </div>

      {/* ═══ Deposit Modal ═══ */}
      <AnimatePresence>
        {depositPool && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center"
            onClick={() => { if (["input", "done"].includes(depositStep)) setDepositPool(null); }}>
            <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} exit={{ scale: 0.9 }}
              className="glass rounded-3xl p-8 max-w-md w-full mx-4" onClick={(e) => e.stopPropagation()}>

              {depositStep === "input" && (
                <div>
                  <h3 className="text-xl font-display font-bold mb-2">Deposit to {depositPool.name}</h3>
                  <p className="text-soft text-sm mb-5">Earn <strong className="text-white">{depositPool.baseAPY}% APY</strong></p>

                  <div className="mb-4">
                    <label className="text-xs text-muted font-mono mb-2 block">AMOUNT (USDC)</label>
                    <input type="number" value={depositAmount} onChange={(e) => setDepositAmount(e.target.value)}
                      className="w-full bg-bg-el border border-border text-white px-4 py-3 rounded-xl text-lg font-display font-bold outline-none focus:border-dot-pink/50"
                      placeholder="0.00" />
                    <div className="flex justify-between mt-2 text-[10px] text-muted font-mono">
                      <span>Balance: {formatUsd(usdcBalance)}</span>
                      <div className="flex gap-2">
                        <button onClick={() => setDepositAmount(String(Math.floor(usdcBalance * 0.25)))} className="text-dot-pink hover:underline">25%</button>
                        <button onClick={() => setDepositAmount(String(Math.floor(usdcBalance * 0.5)))} className="text-dot-pink hover:underline">50%</button>
                        <button onClick={() => setDepositAmount(String(usdcBalance))} className="text-dot-pink hover:underline">Max</button>
                      </div>
                    </div>
                  </div>

                  {parseFloat(depositAmount) > 0 && (
                    <div className="bg-bg-el/60 border border-border rounded-xl p-4 mb-4">
                      <div className="text-[9px] text-muted font-mono mb-3 tracking-widest uppercase">EXPECTED RETURNS</div>
                      <div className="grid grid-cols-3 gap-3 text-center">
                        <div><div className="text-[9px] text-muted font-mono mb-1">MONTHLY</div><div className="text-sm font-display font-bold text-success">{formatUsd(parseFloat(depositAmount) * (depositPool.baseAPY / 100) / 12)}</div></div>
                        <div><div className="text-[9px] text-muted font-mono mb-1">6 MONTHS</div><div className="text-sm font-display font-bold text-dot-cyan">{formatUsd(parseFloat(depositAmount) * (depositPool.baseAPY / 100) / 2)}</div></div>
                        <div><div className="text-[9px] text-muted font-mono mb-1">1 YEAR</div><div className="text-sm font-display font-bold text-dot-pink">{formatUsd(parseFloat(depositAmount) * (depositPool.baseAPY / 100))}</div></div>
                      </div>
                    </div>
                  )}

                  {depositError && <div className="bg-danger/10 border border-danger/30 text-danger rounded-xl px-4 py-2 mb-4 text-sm">{depositError}</div>}

                  <div className="flex gap-3">
                    <button onClick={() => setDepositPool(null)} className="flex-1 glass hover:bg-bg-hover text-white font-medium py-3 rounded-xl text-sm">Cancel</button>
                    <button onClick={handleDeposit}
                      className={`flex-1 bg-gradient-to-r ${POOL_STYLES[depositPool.tier]?.gradient || "from-dot-pink to-dot-purple"} text-white font-semibold py-3 rounded-xl text-sm`}>
                      Deposit {formatUsd(parseFloat(depositAmount || "0"))}
                    </button>
                  </div>
                </div>
              )}

              {depositStep === "approving" && (
                <div className="text-center py-6">
                  <div className="relative w-16 h-16 mx-auto mb-5"><div className="absolute inset-0 rounded-full border-[3px] border-warning border-t-transparent animate-spin" /></div>
                  <h3 className="text-lg font-display font-semibold mb-2">Approve USDC</h3>
                  <p className="text-soft text-sm">Confirm in your wallet</p>
                </div>
              )}

              {depositStep === "depositing" && (
                <div className="text-center py-6">
                  <div className="relative w-16 h-16 mx-auto mb-5"><div className="absolute inset-0 rounded-full border-[3px] border-success border-t-transparent animate-spin" /></div>
                  <h3 className="text-lg font-display font-semibold mb-2">Depositing On-Chain...</h3>
                  <p className="text-soft text-sm">Confirm in your wallet</p>
                </div>
              )}

              {depositStep === "saving" && (
                <div className="text-center py-6">
                  <div className="relative w-16 h-16 mx-auto mb-5"><div className="absolute inset-0 rounded-full border-[3px] border-dot-cyan border-t-transparent animate-spin" /></div>
                  <h3 className="text-lg font-display font-semibold mb-2">Syncing...</h3>
                  <p className="text-soft text-sm">Recording your deposit</p>
                </div>
              )}

              {depositStep === "done" && (
                <div className="text-center py-6">
                  <div className="w-16 h-16 rounded-full bg-success/10 border-2 border-success flex items-center justify-center mx-auto mb-5 text-3xl">✓</div>
                  <h3 className="text-lg font-display font-bold mb-2">Deposit Successful!</h3>
                  <p className="text-soft text-sm mb-4">{formatUsd(parseFloat(depositAmount))} deposited to {depositPool.name}</p>
                  {depositError && <p className="text-warning text-xs mb-3">{depositError}</p>}
                  {depositTxHash && (
                    <a href={`https://blockscout-testnet.polkadot.io/tx/${depositTxHash}`} target="_blank" rel="noopener"
                      className="text-dot-pink text-xs font-mono hover:underline">{String(depositTxHash).slice(0, 16)}... ↗</a>
                  )}
                  <button onClick={() => setDepositPool(null)} className="block w-full mt-5 glass hover:bg-bg-hover text-white font-medium py-3 rounded-xl text-sm">Close</button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ═══ Withdraw Modal ═══ */}
      <AnimatePresence>
        {withdrawPool && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center"
            onClick={() => { if (withdrawStep === "input" || withdrawStep === "done") setWithdrawPool(null); }}>
            <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} exit={{ scale: 0.9 }}
              className="glass rounded-3xl p-8 max-w-md w-full mx-4" onClick={(e) => e.stopPropagation()}>

              {withdrawStep === "input" && (() => {
                const pos = getPosition(withdrawPool.id);
                const deposited = pos?.deposited || 0;
                const yieldEarned = pos?.yieldEarned || 0;
                const withdrawable = deposited + yieldEarned;
                return (
                  <div>
                    <h3 className="text-xl font-display font-bold mb-2">Withdraw from {withdrawPool.name}</h3>
                    <div className="bg-bg-el/60 border border-border rounded-xl p-4 mb-5">
                      <div className="grid grid-cols-3 gap-3 text-center">
                        <div><div className="text-[9px] text-muted font-mono mb-1">DEPOSITED</div><div className="text-sm font-display font-bold">{formatUsd(deposited)}</div></div>
                        <div><div className="text-[9px] text-muted font-mono mb-1">YIELD</div><div className="text-sm font-display font-bold text-success">{formatUsd(yieldEarned)}</div></div>
                        <div><div className="text-[9px] text-muted font-mono mb-1">TOTAL</div><div className="text-sm font-display font-bold text-dot-pink">{formatUsd(withdrawable)}</div></div>
                      </div>
                    </div>
                    <div className="mb-4">
                      <label className="text-xs text-muted font-mono mb-2 block">AMOUNT (USDC)</label>
                      <input type="number" value={withdrawAmount} onChange={(e) => setWithdrawAmount(e.target.value)}
                        className="w-full bg-bg-el border border-border text-white px-4 py-3 rounded-xl text-lg font-display font-bold outline-none focus:border-dot-pink/50"
                        placeholder="0.00" />
                      <div className="flex justify-between mt-2">
                        <span className="text-[10px] text-muted font-mono">Withdraws from yield first</span>
                        <div className="flex gap-2">
                          {yieldEarned > 0 && <button onClick={() => setWithdrawAmount(String(yieldEarned))} className="text-[10px] text-success font-mono hover:underline">Yield</button>}
                          <button onClick={() => setWithdrawAmount(String(deposited))} className="text-[10px] text-dot-pink font-mono hover:underline">Deposit</button>
                          <button onClick={() => setWithdrawAmount(String(withdrawable))} className="text-[10px] text-dot-pink font-mono hover:underline">Max</button>
                        </div>
                      </div>
                    </div>
                    {withdrawError && <div className="bg-danger/10 border border-danger/30 text-danger rounded-xl px-4 py-2 mb-4 text-sm">{withdrawError}</div>}
                    <div className="flex gap-3">
                      <button onClick={() => setWithdrawPool(null)} className="flex-1 glass hover:bg-bg-hover text-white font-medium py-3 rounded-xl text-sm">Cancel</button>
                      <button onClick={handleWithdraw} className="flex-1 bg-danger hover:bg-danger/80 text-white font-semibold py-3 rounded-xl text-sm">
                        Withdraw {formatUsd(parseFloat(withdrawAmount || "0"))}
                      </button>
                    </div>
                  </div>
                );
              })()}

              {withdrawStep === "withdrawing" && (
                <div className="text-center py-6">
                  <div className="relative w-16 h-16 mx-auto mb-5"><div className="absolute inset-0 rounded-full border-[3px] border-danger border-t-transparent animate-spin" /></div>
                  <h3 className="text-lg font-display font-semibold mb-2">Withdrawing...</h3>
                  <p className="text-soft text-sm">Confirm in your wallet</p>
                </div>
              )}

              {withdrawStep === "done" && (
                <div className="text-center py-6">
                  <div className="w-16 h-16 rounded-full bg-success/10 border-2 border-success flex items-center justify-center mx-auto mb-5 text-3xl">✓</div>
                  <h3 className="text-lg font-display font-bold mb-2">Withdrawn!</h3>
                  <button onClick={() => setWithdrawPool(null)} className="block w-full mt-5 glass hover:bg-bg-hover text-white font-medium py-3 rounded-xl text-sm">Close</button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}