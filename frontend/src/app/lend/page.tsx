"use client";

import { useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { motion, AnimatePresence } from "framer-motion";
import { api } from "../../services/api";
import { useApproveUSDC, useDepositPool, useWithdrawPool, useUSDCBalance } from "../../hooks/useContracts";
import { CONTRACTS } from "../../constants/contracts";

const POOL_STYLES: Record<string, { gradient: string; glow: string }> = {
  Stable: { gradient: "from-success to-emerald-400", glow: "#00E68A" },
  Growth: { gradient: "from-warning to-orange-400", glow: "#FFB800" },
  Alpha:  { gradient: "from-dot-pink to-dot-purple", glow: "#E6007A" },
};

export default function LendPage() {
  const { address, isConnected } = useAccount();
  const [pools, setPools] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Deposit modal state
  const [depositPool, setDepositPool] = useState<any>(null);
  const [depositAmount, setDepositAmount] = useState("");
  const [depositStep, setDepositStep] = useState<"input" | "approving" | "depositing" | "done">("input");
  const [depositError, setDepositError] = useState("");
  const [depositTxHash, setDepositTxHash] = useState("");

  const { approve: approveUSDC } = useApproveUSDC();
  const { deposit: depositOnChain } = useDepositPool();
  const { balance: usdcBalance } = useUSDCBalance(address as `0x${string}`);

  useEffect(() => {
    api.getPools()
      .then((d) => setPools(d.pools || []))
      .catch(() => setPools([]))
      .finally(() => setLoading(false));
  }, []);

  const handleDeposit = async () => {
    const amt = parseFloat(depositAmount);
    if (!amt || amt <= 0) { setDepositError("Enter a valid amount"); return; }
    if (amt > usdcBalance) { setDepositError(`Insufficient USDC (balance: $${usdcBalance.toLocaleString()})`); return; }

    setDepositError("");
    try {
      // Step 1: Approve USDC to Pool
      setDepositStep("approving");
      await approveUSDC(CONTRACTS.pool, amt);

      // Step 2: Deposit on-chain
      setDepositStep("depositing");
      const tx = await depositOnChain(depositPool.id, amt);
      setDepositTxHash(tx as string);

      setDepositStep("done");
    } catch (e: any) {
      setDepositError(e?.shortMessage || e?.message || "Transaction failed");
      setDepositStep("input");
    }
  };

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
    <div className="max-w-5xl mx-auto px-4 md:px-6 py-8 md:py-10">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-2xl md:text-3xl font-display font-bold mb-1">Earn by Lending</h1>
        <p className="text-soft mb-2 font-light">Deposit stablecoins into risk-tiered pools. Earn yield from creator loan interest.</p>
        <p className="text-sm text-muted font-mono mb-12">USDC Balance: ${usdcBalance.toLocaleString()}</p>
      </motion.div>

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
              const risk = p.tier || "Stable";
              const style = POOL_STYLES[risk] || POOL_STYLES.Stable;
              const tvl = p.totalDeposits >= 1e6 ? `$${(p.totalDeposits / 1e6).toFixed(2)}M` : p.totalDeposits >= 1e3 ? `$${(p.totalDeposits / 1e3).toFixed(0)}K` : `$${p.totalDeposits}`;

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
                      <div className="flex justify-between"><span className="text-muted">TVL</span><span className="font-semibold font-mono">{tvl}</span></div>
                      <div className="flex justify-between"><span className="text-muted">Utilization</span><span className="font-semibold font-mono">{p.utilization}%</span></div>
                    </div>

                    <div className="h-2 bg-bg-hover rounded-full overflow-hidden mb-6">
                      <motion.div initial={{ width: 0 }} whileInView={{ width: `${p.utilization}%` }}
                        transition={{ duration: 1.2, delay: 0.3 }} viewport={{ once: true }}
                        className={`h-full rounded-full bg-gradient-to-r ${style.gradient}`} />
                    </div>

                    <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                      onClick={() => { setDepositPool(p); setDepositAmount(""); setDepositStep("input"); setDepositError(""); setDepositTxHash(""); }}
                      className={`w-full bg-gradient-to-r ${style.gradient} text-white font-semibold py-3.5 rounded-xl text-sm transition-all`}
                      style={{ boxShadow: `0 10px 30px -10px ${style.glow}40` }}>
                      Deposit USDC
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
            onClick={() => { if (depositStep === "input" || depositStep === "done") setDepositPool(null); }}>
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
                      <span>Balance: ${usdcBalance.toLocaleString()}</span>
                      <div className="flex gap-2">
                        <button onClick={() => setDepositAmount(String(Math.floor(usdcBalance * 0.25)))} className="text-dot-pink hover:underline">25%</button>
                        <button onClick={() => setDepositAmount(String(Math.floor(usdcBalance * 0.5)))} className="text-dot-pink hover:underline">50%</button>
                        <button onClick={() => setDepositAmount(String(usdcBalance))} className="text-dot-pink hover:underline">Max</button>
                      </div>
                    </div>
                  </div>

                  {depositError && <div className="bg-danger/10 border border-danger/30 text-danger rounded-xl px-4 py-2 mb-4 text-sm">{depositError}</div>}

                  <div className="flex gap-3">
                    <button onClick={() => setDepositPool(null)} className="flex-1 glass hover:bg-bg-hover text-white font-medium py-3 rounded-xl text-sm">Cancel</button>
                    <button onClick={handleDeposit}
                      className={`flex-1 bg-gradient-to-r ${POOL_STYLES[depositPool.tier]?.gradient || "from-dot-pink to-dot-purple"} text-white font-semibold py-3 rounded-xl text-sm`}>
                      Deposit ${parseFloat(depositAmount || "0").toLocaleString()}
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
                  <h3 className="text-lg font-display font-semibold mb-2">Depositing to {depositPool.name}...</h3>
                  <p className="text-soft text-sm">Confirm in your wallet</p>
                </div>
              )}

              {depositStep === "done" && (
                <div className="text-center py-6">
                  <div className="w-16 h-16 rounded-full bg-success/10 border-2 border-success flex items-center justify-center mx-auto mb-5 text-3xl">✓</div>
                  <h3 className="text-lg font-display font-bold mb-2">Deposit Successful!</h3>
                  <p className="text-soft text-sm mb-4">${parseFloat(depositAmount).toLocaleString()} deposited to {depositPool.name}</p>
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
    </div>
  );
}