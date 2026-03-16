"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { motion } from "framer-motion";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/borrow", label: "Borrow" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/lend", label: "Lend" },
  { href: "/explore", label: "Explore" },
];

export function Navbar() {
  const path = usePathname();
  return (
    <motion.nav
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="sticky top-0 z-50 bg-bg/70 backdrop-blur-2xl border-b border-border/40"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between h-16 px-6">
        <div className="flex items-center gap-8">
          <Link href="/" className="flex items-center gap-3 group">
            {/* Polkadot-inspired logo */}
            <div className="relative w-9 h-9">
              <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-dot-pink to-dot-purple animate-glow-pulse" />
              <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-dot-pink to-dot-purple flex items-center justify-center">
                <span className="font-display font-bold text-sm text-white">S</span>
              </div>
            </div>
            <span className="font-display font-bold text-lg tracking-tight text-white group-hover:text-gradient transition-all">
              SocialFi
            </span>
            <span className="bg-dot-pink/10 text-dot-pink text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border border-dot-pink/20">
              DOT
            </span>
          </Link>
          <div className="flex gap-0.5 bg-bg-el/50 rounded-xl p-1">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className={`relative px-4 py-1.5 text-sm font-medium rounded-lg transition-all duration-200 ${
                  path === n.href
                    ? "text-white"
                    : "text-soft hover:text-white"
                }`}
              >
                {path === n.href && (
                  <motion.div
                    layoutId="nav-active"
                    className="absolute inset-0 bg-dot-pink/15 border border-dot-pink/20 rounded-lg"
                    transition={{ type: "spring", bounce: 0.15, duration: 0.5 }}
                  />
                )}
                <span className="relative z-10">{n.label}</span>
              </Link>
            ))}
          </div>
        </div>
        <ConnectButton />
      </div>
    </motion.nav>
  );
}
