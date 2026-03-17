"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAccount } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { motion, AnimatePresence } from "framer-motion";
import { useState, useEffect } from "react";
import { api } from "../../services/api";
import { useUSDCBalance } from "../../hooks/useContracts";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/borrow", label: "Borrow" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/lend", label: "Lend" },
  { href: "/explore", label: "Explore" },
];

function formatBalance(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return n.toLocaleString(undefined, { maximumFractionDigits: 0 });
}

export function Navbar() {
  const path = usePathname();
  const { address, isConnected } = useAccount();
  const [open, setOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const { balance: usdcBalance } = useUSDCBalance(address as `0x${string}`);

  useEffect(() => {
    const token = typeof window !== "undefined" ? localStorage.getItem("ss_token") : null;
    if (!isConnected || !token) { setIsAdmin(false); return; }
    api.adminCheck().then((r) => setIsAdmin(r.isAdmin)).catch(() => setIsAdmin(false));
  }, [isConnected]);

  const navItems = isAdmin ? [...NAV, { href: "/admin", label: "Admin" }] : NAV;

  return (
    <>
      <motion.nav initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
        className="sticky top-0 z-50 bg-bg/70 backdrop-blur-2xl border-b border-border/40"
      >
        <div className="max-w-7xl mx-auto flex items-center justify-between h-14 md:h-16 px-4 md:px-6">
          <Link href="/" className="flex items-center gap-2 md:gap-3 group">
            <div className="relative w-8 h-8 md:w-9 md:h-9">
              <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-dot-pink to-dot-purple animate-glow-pulse" />
              <div className="relative w-8 h-8 md:w-9 md:h-9 rounded-xl bg-gradient-to-br from-dot-pink to-dot-purple flex items-center justify-center">
                <span className="font-display font-bold text-xs md:text-sm text-white">S</span>
              </div>
            </div>
            <span className="font-display font-bold text-base md:text-lg tracking-tight text-white">SocialFi</span>
          </Link>

          <div className="hidden md:flex gap-0.5 bg-bg-el/50 rounded-xl p-1">
            {navItems.map((n) => (
              <Link key={n.href} href={n.href}
                className={`relative px-4 py-1.5 text-sm font-medium rounded-lg transition-all duration-200 ${
                  path === n.href ? "text-white" : "text-soft hover:text-white"
                } ${n.href === "/admin" ? "text-danger" : ""}`}>
                {path === n.href && (
                  <motion.div layoutId="nav-active"
                    className={`absolute inset-0 border rounded-lg ${
                      n.href === "/admin" ? "bg-danger/15 border-danger/20" : "bg-dot-pink/15 border-dot-pink/20"
                    }`}
                    transition={{ type: "spring", bounce: 0.15, duration: 0.5 }} />
                )}
                <span className="relative z-10 flex items-center gap-1.5">
                  {n.href === "/admin" && <span className="text-xs">🔐</span>}
                  {n.label}
                </span>
              </Link>
            ))}
          </div>

          <div className="flex items-center gap-3">
            {/* USDC Balance badge */}
            {isConnected && usdcBalance > 0 && (
              <div className="hidden md:flex items-center gap-1.5 bg-bg-el/60 border border-border/40 rounded-lg px-3 py-1.5">
                <div className="w-4 h-4 rounded-full bg-blue-500 flex items-center justify-center text-[8px] font-bold text-white">$</div>
                <span className="text-xs font-mono font-semibold text-white">{formatBalance(usdcBalance)}</span>
                <span className="text-[9px] text-muted font-mono">USDC</span>
              </div>
            )}

            <div className="hidden sm:block">
              <ConnectButton />
            </div>
            <div className="sm:hidden flex items-center gap-2">
              {isConnected && usdcBalance > 0 && (
                <div className="flex items-center gap-1 bg-bg-el/60 border border-border/40 rounded-lg px-2 py-1">
                  <span className="text-[10px] font-mono font-semibold text-white">${formatBalance(usdcBalance)}</span>
                </div>
              )}
              <ConnectButton.Custom>
                {({ account, openConnectModal, openAccountModal, mounted }) => {
                  if (!mounted) return null;
                  if (!account) return (
                    <button onClick={openConnectModal} className="bg-dot-pink text-white text-xs font-semibold px-3 py-2 rounded-lg">
                      Connect
                    </button>
                  );
                  return (
                    <button onClick={openAccountModal} className="bg-bg-el border border-border text-white text-xs font-mono px-3 py-2 rounded-lg">
                      {account.displayName}
                    </button>
                  );
                }}
              </ConnectButton.Custom>
            </div>

            <button onClick={() => setOpen(!open)} className="md:hidden flex flex-col gap-1.5 p-2">
              <motion.div animate={{ rotate: open ? 45 : 0, y: open ? 6 : 0 }} className="w-5 h-0.5 bg-white rounded-full" />
              <motion.div animate={{ opacity: open ? 0 : 1 }} className="w-5 h-0.5 bg-white rounded-full" />
              <motion.div animate={{ rotate: open ? -45 : 0, y: open ? -6 : 0 }} className="w-5 h-0.5 bg-white rounded-full" />
            </button>
          </div>
        </div>
      </motion.nav>

      <AnimatePresence>
        {open && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/50 z-40 md:hidden" onClick={() => setOpen(false)} />
            <motion.div
              initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="fixed top-0 right-0 h-full w-64 bg-bg-card border-l border-border z-50 md:hidden p-6 pt-20"
            >
              {isConnected && usdcBalance > 0 && (
                <div className="flex items-center gap-2 bg-bg-el/60 border border-border/40 rounded-xl px-4 py-3 mb-4">
                  <div className="w-5 h-5 rounded-full bg-blue-500 flex items-center justify-center text-[9px] font-bold text-white">$</div>
                  <span className="text-sm font-mono font-semibold">{formatBalance(usdcBalance)} USDC</span>
                </div>
              )}
              <div className="flex flex-col gap-2">
                {navItems.map((n) => (
                  <Link key={n.href} href={n.href} onClick={() => setOpen(false)}
                    className={`px-4 py-3 rounded-xl text-sm font-medium transition-all flex items-center gap-2 ${
                      path === n.href
                        ? n.href === "/admin" ? "bg-danger/15 border border-danger/20 text-danger" : "bg-dot-pink/15 border border-dot-pink/20 text-white"
                        : n.href === "/admin" ? "text-danger/70 hover:text-danger hover:bg-danger/10" : "text-soft hover:text-white hover:bg-bg-hover"
                    }`}>
                    {n.href === "/admin" && <span>🔐</span>}
                    {n.label}
                  </Link>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}