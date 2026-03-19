"use client";

import { useState, useEffect, Suspense } from "react";
import { useAccount } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { motion, AnimatePresence } from "framer-motion";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { api } from "../../services/api";
import { useApproveUSDC, useCreateLoan, useUSDCBalance } from "../../hooks/useContracts";
import { CONTRACTS } from "../../constants/contracts";
import { useAuth } from "../../providers/AuthProvider";

type Step = "youtube" | "scoring" | "ineligible" | "has-loan" | "configure" | "approving" | "confirm" | "done";

function BorrowContent() {
  const { address, isConnected } = useAccount();
  const { authed, signing } = useAuth();
  const { approve: approveUSDC, isPending: approving } = useApproveUSDC();
  const { createLoan: createLoanOnChain, isPending: creating, hash: txHash } = useCreateLoan();
  const { balance: usdcBalance } = useUSDCBalance(address as `0x${string}`);
  const searchParams = useSearchParams();

  const [step, setStep] = useState<Step>("youtube");
  const [scoreData, setScoreData] = useState<any>(null);
  const [loanAmt, setLoanAmt] = useState(5000);
  const [term, setTerm] = useState(6);
  const [loanResult, setLoanResult] = useState<any>(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [availableForLoans, setAvailableForLoans] = useState<number | null>(null);

  const maxLoan = scoreData?.maxLoan || 0;
  const apr = scoreData?.rate ? scoreData.rate / 100 : 0;
  const monthly = term > 0 ? Math.round((loanAmt * (1 + (apr / 100) * (term / 12))) / term) : 0;

  const handleDemoMode = async () => {
    setDemoLoading(true);
    setError("");
    try {
      const res = await api.demoSeed("DemoCreator");
      const creator = res.creator;
      if (!creator?.nftTokenId) {
        setError("Demo setup failed — NFT mint unsuccessful. Check backend chain connection.");
        setDemoLoading(false);
        return;
      }
      // Set score data from demo creator
      setScoreData({
        revenueStability: 25, revenueGrowth: 16, channelStrength: 17,
        nicheCPM: 13, dataLongevity: 14, totalScore: 85,
        tier: "standard", maxLoan: creator.maxLoan || 50000,
        rate: 1050, nftTokenId: creator.nftTokenId,
      });
      // Fetch available liquidity
      api.stats().then((s: any) => setAvailableForLoans(s.availableForLoans ?? null)).catch(() => {});
      setStep("configure");
    } catch (e: any) {
      setError(e.message || "Demo setup failed");
    } finally {
      setDemoLoading(false);
    }
  };

  // Process score result — route to ineligible or configure
  const processScore = (score: any) => {
    setScoreData(score);
    if (!score || score.totalScore < 60 || score.tier === "ineligible" || score.maxLoan <= 0) {
      setStep("ineligible");
    } else {
      setLoanAmt(Math.min(5000, score.maxLoan));
      api.stats().then((s: any) => setAvailableForLoans(s.availableForLoans ?? null)).catch(() => {});
      setStep("configure");
    }
  };

  useEffect(() => {
    if (!authed) return;
    setChecking(true);

    const ytStatus = searchParams.get("youtube");

    api.creatorStatus()
      .then((status: any) => {
        if (status.hasActiveLoan) {
          setStep("has-loan");
          return;
        }
        if (ytStatus === "connected" && status.connected) {
          setStep("scoring");
          api.calcScore()
            .then((res) => processScore(res.score))
            .catch((e: any) => { setError(e.message); setStep("youtube"); });
        } else if (ytStatus === "error") {
          setError(searchParams.get("msg") ? decodeURIComponent(searchParams.get("msg")!) : "YouTube connection failed.");
          setStep("youtube");
        } else if (status.connected) {
          setStep("scoring");
          api.calcScore()
            .then((res) => processScore(res.score))
            .catch((e: any) => { setError(e.message); setStep("youtube"); });
        } else {
          setStep("youtube");
        }
      })
      .catch(() => {
        if (ytStatus === "error") setError("YouTube connection failed.");
        setStep("youtube");
      })
      .finally(() => setChecking(false));
  }, [authed, searchParams]);

  const handleYouTube = async () => {
    setError("");
    try {
      const res = await api.youtubeAuthUrl();
      window.location.href = res.authUrl;
    } catch (e: any) {
      setError(e.message || "Failed to get YouTube auth URL");
    }
  };

  const handleConfirm = async () => {
    setError("");
    const tokenId = scoreData?.nftTokenId;
    if (!tokenId) {
      setError("No Creator NFT found. Please re-score your channel.");
      return;
    }

    try {
      // Step 1: Approve USDC spending by the Vault
      setStep("approving");
      await approveUSDC(CONTRACTS.vault, loanAmt * 2);

      // Step 2: Create loan on-chain
      setStep("confirm");
      const tx = await createLoanOnChain(tokenId, loanAmt, term);

      // Step 3: Save to backend DB with tx hash
      const backendRes = await api.createLoan(tokenId, loanAmt, term, tx as string);
      setLoanResult({ ...backendRes, txHash: tx });
      setStep("done");
    } catch (e: any) {
      const msg = e?.shortMessage || e?.message || "Transaction failed";
      setError(msg);
      setStep("configure");
    }
  };

  if (!isConnected) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center">
          <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-dot-pink/20 to-dot-purple/10 border border-dot-pink/30 flex items-center justify-center mx-auto mb-7 text-4xl animate-float">💳</div>
          <h2 className="text-3xl font-display font-bold mb-3">Connect Your Wallet</h2>
          <p className="text-soft mb-8 font-light">Connect on Polkadot Hub TestNet to start borrowing</p>
          <ConnectButton />
        </motion.div>
      </div>
    );
  }

  if (signing) {
    return (
      <div className="max-w-3xl mx-auto px-4 md:px-6 py-8 md:py-14">
        <div className="glass rounded-3xl p-14 text-center">
          <div className="relative w-16 h-16 mx-auto mb-5">
            <div className="absolute inset-0 rounded-full border-[3px] border-dot-pink border-t-transparent animate-spin" />
          </div>
          <p className="text-soft font-light">Signing in to SocialFi...</p>
          <p className="text-xs text-muted mt-2">Confirm the signature in your wallet</p>
        </div>
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="max-w-3xl mx-auto px-4 md:px-6 py-8 md:py-14">
        <div className="glass rounded-3xl p-14 text-center">
          <p className="text-soft font-light">Waiting for authentication...</p>
        </div>
      </div>
    );
  }

  if (checking) {
    return (
      <div className="max-w-3xl mx-auto px-4 md:px-6 py-8 md:py-14">
        <div className="glass rounded-3xl p-14 text-center">
          <div className="relative w-16 h-16 mx-auto mb-5">
            <div className="absolute inset-0 rounded-full border-[3px] border-dot-pink border-t-transparent animate-spin" />
          </div>
          <p className="text-soft font-light">Checking your account...</p>
        </div>
      </div>
    );
  }

  const stepLabels = ["Link YouTube", "Get Scored", "Choose Terms", "Confirm", "Receive"];
  const activeSteps = (step === "ineligible" || step === "has-loan") ? 1 : { youtube: 0, scoring: 1, configure: 2, approving: 3, confirm: 3, done: 4 }[step] ?? 0;

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-6 py-8 md:py-14">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-3xl font-display font-bold mb-2">Borrow Against Your Channel</h1>
        <p className="text-soft mb-12 font-light">Connect YouTube, get scored, receive your loan.</p>
      </motion.div>

      {error && (
        <div className="bg-danger/10 border border-danger/30 text-danger rounded-xl px-5 py-3 mb-6 text-sm">
          {error}
          <button onClick={() => setError("")} className="ml-3 text-danger/60 hover:text-danger">✕</button>
        </div>
      )}

      {step !== "ineligible" && step !== "has-loan" && (
        <div className="flex mb-14">
          {stepLabels.map((l, i) => {
            const done = i < activeSteps || step === "done";
            const cur = i === activeSteps && step !== "done";
            return (
              <div key={i} className="flex-1 flex flex-col items-center relative">
                {i > 0 && <div className={`absolute left-[-50%] top-4 w-full h-[2px] ${done || cur ? "bg-gradient-to-r from-dot-pink to-dot-purple" : "bg-border"}`} />}
                <motion.div animate={{ scale: cur ? 1.15 : 1 }}
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold z-10 border-2 transition-all ${
                    done ? "bg-dot-pink border-dot-pink text-white shadow-[0_0_20px_#E6007A40]"
                    : cur ? "bg-bg-el border-dot-pink text-dot-pink" : "bg-bg-card border-border text-muted"
                  }`}>{done ? "✓" : i + 1}</motion.div>
                <span className={`text-[10px] mt-2 font-mono tracking-wide ${done || cur ? "text-white" : "text-muted"}`}>{l}</span>
              </div>
            );
          })}
        </div>
      )}

      <AnimatePresence mode="wait">
        {/* Auth */}
        {/* YouTube */}
        {step === "youtube" && (
          <motion.div key="yt" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="glass rounded-3xl p-14 text-center">
            <div className="w-20 h-20 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center mx-auto mb-7 text-4xl animate-float">🎬</div>
            <h3 className="text-2xl font-display font-semibold mb-3">Link Your YouTube Channel</h3>
            <p className="text-soft mb-8 max-w-md mx-auto font-light">You'll be redirected to Google to authorize read-only access.</p>
            <button onClick={handleYouTube} className="bg-red-600 hover:bg-red-500 text-white font-semibold px-8 py-4 rounded-2xl transition-all hover:-translate-y-0.5">
              Connect with YouTube
            </button>

            {/* Demo Mode */}
            <div className="mt-10 pt-8 border-t border-border/30">
              <p className="text-[11px] text-muted font-mono tracking-wide uppercase mb-4">Don't have a monetized channel?</p>
              <button onClick={handleDemoMode} disabled={demoLoading}
                className="bg-gradient-to-r from-dot-pink/20 to-dot-purple/20 border border-dot-pink/30 text-dot-pink font-semibold px-8 py-3.5 rounded-2xl transition-all hover:border-dot-pink/60 hover:-translate-y-0.5 disabled:opacity-50">
                {demoLoading ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-dot-pink border-t-transparent rounded-full animate-spin" />
                    Setting up demo...
                  </span>
                ) : "🚀 Try Demo Mode"}
              </button>
              <p className="text-[10px] text-muted mt-3 max-w-sm mx-auto">Creates a test creator profile with 450K subscribers, score 85, and mints 100K test USDC to your wallet.</p>
            </div>
          </motion.div>
        )}

        {/* Scoring */}
        {step === "scoring" && (
          <motion.div key="sc" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
            className="glass rounded-3xl p-14 text-center">
            <div className="relative w-20 h-20 mx-auto mb-7">
              <div className="absolute inset-0 rounded-full border-[3px] border-dot-pink/30" />
              <div className="absolute inset-0 rounded-full border-[3px] border-dot-pink border-t-transparent animate-spin" />
            </div>
            <h3 className="text-2xl font-display font-semibold mb-2">Analyzing Creator Data...</h3>
            <p className="text-soft font-light">Calculating your Creator Score</p>
          </motion.div>
        )}

        {/* ═══ INELIGIBLE — blocks user from proceeding ═══ */}
        {step === "ineligible" && scoreData && (
          <motion.div key="ineligible" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="space-y-6">

            {/* Score card with red/warning styling */}
            <div className="glass rounded-3xl p-7 border-danger/20 relative overflow-hidden">
              <div className="absolute -top-20 -right-20 w-60 h-60 bg-danger/5 rounded-full blur-[80px]" />
              <div className="flex justify-between items-center relative">
                <div>
                  <h3 className="font-display font-semibold mb-5 text-lg">Your Creator Score</h3>
                  <div className="flex gap-7 flex-wrap">
                    {[
                      { label: "Stability", val: scoreData.revenueStability || 0 },
                      { label: "Growth", val: scoreData.revenueGrowth || 0 },
                      { label: "Channel", val: scoreData.channelStrength || 0 },
                      { label: "CPM", val: scoreData.nicheCPM || 0 },
                      { label: "Longevity", val: scoreData.dataLongevity || 0 },
                    ].map((m) => (
                      <div key={m.label}>
                        <div className="text-[10px] text-muted mb-1 font-mono tracking-widest uppercase">{m.label}</div>
                        <div className={`text-sm font-semibold ${m.val > 0 ? "text-warning" : "text-danger"}`}>{m.val}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="relative">
                  <svg className="w-24 h-24 -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="42" fill="none" stroke="#1A1A2E" strokeWidth="6" />
                    <circle cx="50" cy="50" r="42" fill="none" stroke="#FF3B5C" strokeWidth="6" strokeLinecap="round"
                      strokeDasharray={`${(scoreData.totalScore || 0) * 2.64} 264`} />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-3xl font-display font-bold text-danger">{scoreData.totalScore || 0}</span>
                    <span className="text-[9px] text-danger font-mono uppercase">INELIGIBLE</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Block message */}
            <div className="glass rounded-3xl p-8 border-danger/10 text-center">
              <div className="w-16 h-16 rounded-2xl bg-danger/10 border border-danger/30 flex items-center justify-center mx-auto mb-5 text-3xl">
                🚫
              </div>
              <h3 className="text-xl font-display font-bold mb-3 text-danger">Not Eligible for a Loan</h3>
              <p className="text-soft mb-6 max-w-md mx-auto font-light">
                Your Creator Score is below 60. A minimum score of 60 is required to qualify for a loan.
              </p>

              <div className="glass rounded-2xl p-5 text-left max-w-md mx-auto mb-6">
                <h4 className="text-sm font-semibold mb-3">How to improve your score:</h4>
                <div className="space-y-2.5">
                  {[
                    { icon: "📈", text: "Maintain consistent monthly revenue for 6+ months" },
                    { icon: "🔥", text: "Grow your subscriber base and engagement" },
                    { icon: "💰", text: "Focus on higher-CPM content niches" },
                    { icon: "📊", text: "Build a longer track record of monetized content" },
                  ].map((tip) => (
                    <div key={tip.text} className="flex gap-3 items-start">
                      <span className="text-sm">{tip.icon}</span>
                      <span className="text-xs text-soft">{tip.text}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex gap-3 justify-center">
                <button onClick={() => { setStep("youtube"); setScoreData(null); }}
                  className="glass hover:bg-bg-hover text-white font-medium px-6 py-3 rounded-xl text-sm transition-all">
                  Try Another Channel
                </button>
                <Link href="/dashboard"
                  className="bg-gradient-to-r from-dot-pink to-dot-purple text-white px-6 py-3 rounded-xl text-sm font-semibold">
                  View Dashboard
                </Link>
              </div>
            </div>
          </motion.div>
        )}

        {/* ═══ HAS ACTIVE LOAN — blocks user from borrowing again ═══ */}
        {step === "has-loan" && (
          <motion.div key="has-loan" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="glass rounded-3xl p-10 text-center">
            <div className="w-16 h-16 rounded-2xl bg-warning/10 border border-warning/30 flex items-center justify-center mx-auto mb-5 text-3xl">
              ⚠️
            </div>
            <h3 className="text-xl font-display font-bold mb-3 text-warning">Active Loan Exists</h3>
            <p className="text-soft mb-6 max-w-md mx-auto font-light">
              You already have an active or pending loan. You must fully repay your current loan before taking a new one.
            </p>
            <div className="glass rounded-2xl p-5 max-w-sm mx-auto mb-6 text-left">
              <h4 className="text-sm font-semibold mb-3">What you can do:</h4>
              <div className="space-y-2.5">
                <div className="flex gap-3 items-start">
                  <span className="text-sm">💰</span>
                  <span className="text-xs text-soft">Go to Dashboard and repay your current loan</span>
                </div>
                <div className="flex gap-3 items-start">
                  <span className="text-sm">📊</span>
                  <span className="text-xs text-soft">Track your repayment progress</span>
                </div>
                <div className="flex gap-3 items-start">
                  <span className="text-sm">🔄</span>
                  <span className="text-xs text-soft">Once fully repaid, come back to borrow again</span>
                </div>
              </div>
            </div>
            <Link href="/dashboard"
              className="bg-gradient-to-r from-dot-pink to-dot-purple text-white px-8 py-3 rounded-xl text-sm font-semibold inline-block">
              Go to Dashboard →
            </Link>
          </motion.div>
        )}

        {/* Configure — only reachable if score >= 60 */}
        {step === "configure" && scoreData && (
          <motion.div key="cfg" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-6">
            <div className="glass rounded-3xl p-7 flex justify-between items-center relative overflow-hidden">
              <div className="absolute -top-20 -right-20 w-60 h-60 bg-success/5 rounded-full blur-[80px]" />
              <div>
                <h3 className="font-display font-semibold mb-5 text-lg">Your Creator Score</h3>
                <div className="flex gap-7 flex-wrap">
                  {[
                    { label: "Stability", val: scoreData.revenueStability, c: "text-success" },
                    { label: "Growth", val: scoreData.revenueGrowth, c: "text-dot-pink" },
                    { label: "Channel", val: scoreData.channelStrength, c: "text-warning" },
                    { label: "CPM", val: scoreData.nicheCPM, c: "text-dot-cyan" },
                    { label: "Longevity", val: scoreData.dataLongevity, c: "text-dot-purple" },
                  ].map((m) => (
                    <div key={m.label}>
                      <div className="text-[10px] text-muted mb-1 font-mono tracking-widest uppercase">{m.label}</div>
                      <div className={`text-sm font-semibold ${m.c}`}>{m.val}</div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="relative">
                <svg className="w-24 h-24 -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="42" fill="none" stroke="#1A1A2E" strokeWidth="6" />
                  <circle cx="50" cy="50" r="42" fill="none" stroke="url(#sg)" strokeWidth="6" strokeLinecap="round"
                    strokeDasharray={`${scoreData.totalScore * 2.64} 264`} />
                  <defs><linearGradient id="sg" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stopColor="#E6007A" /><stop offset="100%" stopColor="#06B6D4" /></linearGradient></defs>
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-display font-bold">{scoreData.totalScore}</span>
                  <span className="text-[9px] text-dot-pink font-mono uppercase">{scoreData.tier}</span>
                </div>
              </div>
            </div>

            {/* Available Liquidity */}
            {availableForLoans !== null && (
              <div className="glass rounded-2xl p-5 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-success/10 border border-success/20 flex items-center justify-center text-lg">💰</div>
                  <div>
                    <div className="text-[10px] text-muted font-mono tracking-widest uppercase">AVAILABLE POOL LIQUIDITY</div>
                    <div className="text-lg font-display font-bold text-success">
                      ${availableForLoans >= 1e6 ? `${(availableForLoans / 1e6).toFixed(2)}M` : availableForLoans >= 1e3 ? `${(availableForLoans / 1e3).toFixed(1)}K` : availableForLoans.toLocaleString()}
                    </div>
                  </div>
                </div>
                {availableForLoans < 1000 && (
                  <span className="text-[9px] font-mono text-warning bg-warning/10 border border-warning/20 px-3 py-1.5 rounded-lg">Low liquidity</span>
                )}
              </div>
            )}

            <div className="glass rounded-3xl p-7">
              <h3 className="font-display font-semibold mb-7 text-lg">Configure Your Loan</h3>
              <div className="mb-8">
                <div className="flex justify-between mb-3">
                  <span className="text-sm text-soft">Loan Amount</span>
                  <span className="text-2xl font-display font-bold">${loanAmt.toLocaleString()}</span>
                </div>
                <input type="range" min={500} max={maxLoan} step={100} value={loanAmt}
                  onChange={(e) => setLoanAmt(+e.target.value)}
                  className="w-full h-2 rounded-full appearance-none cursor-pointer bg-bg-hover accent-dot-pink" />
                <div className="flex justify-between mt-1.5 text-[10px] text-muted font-mono">
                  <span>$500</span><span>Max: ${maxLoan.toLocaleString()}</span>
                </div>
              </div>
              <div className="mb-8">
                <span className="text-sm text-soft block mb-3">Term</span>
                <div className="flex gap-3">
                  {[3, 6, 9, 12].map((t) => (
                    <motion.button key={t} whileTap={{ scale: 0.96 }} onClick={() => setTerm(t)}
                      className={`flex-1 py-3.5 rounded-xl border font-semibold text-sm transition-all ${
                        t === term ? "border-dot-pink bg-dot-pink/10 text-dot-pink" : "border-border bg-bg-el text-soft"
                      }`}>{t} mo</motion.button>
                  ))}
                </div>
              </div>
              <div className="bg-bg-el/60 border border-border rounded-2xl p-6 grid grid-cols-3 gap-4 text-center">
                <div><div className="text-[10px] text-muted mb-1.5 font-mono">APR</div><div className="text-xl font-display font-bold">{apr}%</div></div>
                <div><div className="text-[10px] text-muted mb-1.5 font-mono">MONTHLY</div><div className="text-xl font-display font-bold text-dot-pink">${monthly.toLocaleString()}</div></div>
                <div><div className="text-[10px] text-muted mb-1.5 font-mono">TOTAL</div><div className="text-xl font-display font-bold text-soft">${(monthly * term).toLocaleString()}</div></div>
              </div>
            </div>

            <motion.button whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }} onClick={handleConfirm}
              className="w-full bg-gradient-to-r from-dot-pink to-dot-purple text-white font-semibold py-4 rounded-2xl text-base">
              Confirm &amp; Receive ${loanAmt.toLocaleString()} USDC
            </motion.button>
          </motion.div>
        )}

        {/* Approving USDC */}
        {step === "approving" && (
          <motion.div key="approving" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="glass rounded-3xl p-14 text-center">
            <div className="relative w-20 h-20 mx-auto mb-7">
              <div className="absolute inset-0 rounded-full border-[3px] border-warning/30" />
              <div className="absolute inset-0 rounded-full border-[3px] border-warning border-t-transparent animate-spin" />
            </div>
            <h3 className="text-2xl font-display font-semibold mb-2">Approve USDC</h3>
            <p className="text-soft font-light">Confirm the approval transaction in your wallet</p>
          </motion.div>
        )}

        {step === "confirm" && (
          <motion.div key="cfm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="glass rounded-3xl p-14 text-center">
            <div className="relative w-20 h-20 mx-auto mb-7">
              <div className="absolute inset-0 rounded-full border-[3px] border-dot-pink border-t-transparent animate-spin" />
            </div>
            <h3 className="text-2xl font-display font-semibold mb-2">Creating Loan On-Chain...</h3>
            <p className="text-soft font-light">Confirm the transaction in your wallet</p>
          </motion.div>
        )}

        {step === "done" && (
          <motion.div key="done" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
            className="glass rounded-3xl p-14 text-center">
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", bounce: 0.5, delay: 0.2 }}
              className="w-24 h-24 rounded-full bg-success/10 border-2 border-success flex items-center justify-center mx-auto mb-7 text-4xl animate-glow-pulse">✓</motion.div>
            <h3 className="text-3xl font-display font-bold mb-3">Loan Created!</h3>
            <p className="text-soft mb-4 font-light">${loanAmt.toLocaleString()} USDC — {term} months at {apr}% APR</p>
            {loanResult?.txHash && (
              <a href={`https://blockscout-testnet.polkadot.io/tx/${loanResult.txHash}`} target="_blank" rel="noopener"
                className="glass rounded-xl px-6 py-3 inline-flex gap-3 items-center font-mono text-sm mb-9 hover:border-dot-pink/30 transition-all">
                <span className="text-muted">Tx:</span>
                <span className="text-dot-pink">{String(loanResult.txHash).slice(0, 10)}...{String(loanResult.txHash).slice(-8)}</span>
                <span className="text-[10px] text-muted">↗</span>
              </a>
            )}
            <div className="flex gap-3 justify-center mt-4">
              <Link href="/dashboard" className="bg-gradient-to-r from-dot-pink to-dot-purple text-white px-6 py-3 rounded-xl text-sm font-semibold">
                Go to Dashboard
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function BorrowPage() {
  return (
    <Suspense fallback={
      <div className="min-h-[80vh] flex items-center justify-center">
        <div className="relative w-12 h-12"><div className="absolute inset-0 rounded-full border-[3px] border-dot-pink border-t-transparent animate-spin" /></div>
      </div>
    }>
      <BorrowContent />
    </Suspense>
  );
}