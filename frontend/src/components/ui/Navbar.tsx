"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { motion, AnimatePresence } from "framer-motion";
import { useState } from "react";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/borrow", label: "Borrow" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/lend", label: "Lend" },
  { href: "/explore", label: "Explore" },
];

export function Navbar() {
  const path = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <>
      <motion.nav initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
        className="sticky top-0 z-50 bg-bg/70 backdrop-blur-2xl border-b border-border/40"
      >
        <div className="max-w-7xl mx-auto flex items-center justify-between h-14 md:h-16 px-4 md:px-6">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2 md:gap-3 group">
            <div className="relative w-8 h-8 md:w-9 md:h-9">
              <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-dot-pink to-dot-purple animate-glow-pulse" />
              <div className="relative w-8 h-8 md:w-9 md:h-9 rounded-xl bg-gradient-to-br from-dot-pink to-dot-purple flex items-center justify-center">
                <span className="font-display font-bold text-xs md:text-sm text-white">S</span>
              </div>
            </div>
            <span className="font-display font-bold text-base md:text-lg tracking-tight text-white">
              SocialFi
            </span>
          </Link>

          {/* Desktop nav */}
          <div className="hidden md:flex gap-0.5 bg-bg-el/50 rounded-xl p-1">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href}
                className={`relative px-4 py-1.5 text-sm font-medium rounded-lg transition-all duration-200 ${
                  path === n.href ? "text-white" : "text-soft hover:text-white"
                }`}>
                {path === n.href && (
                  <motion.div layoutId="nav-active"
                    className="absolute inset-0 bg-dot-pink/15 border border-dot-pink/20 rounded-lg"
                    transition={{ type: "spring", bounce: 0.15, duration: 0.5 }} />
                )}
                <span className="relative z-10">{n.label}</span>
              </Link>
            ))}
          </div>

          {/* Right side */}
          <div className="flex items-center gap-3">
            <div className="hidden sm:block">
              <ConnectButton />
            </div>
            <div className="sm:hidden">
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

            {/* Hamburger — mobile only */}
            <button onClick={() => setOpen(!open)} className="md:hidden flex flex-col gap-1.5 p-2">
              <motion.div animate={{ rotate: open ? 45 : 0, y: open ? 6 : 0 }} className="w-5 h-0.5 bg-white rounded-full" />
              <motion.div animate={{ opacity: open ? 0 : 1 }} className="w-5 h-0.5 bg-white rounded-full" />
              <motion.div animate={{ rotate: open ? -45 : 0, y: open ? -6 : 0 }} className="w-5 h-0.5 bg-white rounded-full" />
            </button>
          </div>
        </div>
      </motion.nav>

      {/* Mobile drawer */}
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
              <div className="flex flex-col gap-2">
                {NAV.map((n) => (
                  <Link key={n.href} href={n.href} onClick={() => setOpen(false)}
                    className={`px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                      path === n.href
                        ? "bg-dot-pink/15 border border-dot-pink/20 text-white"
                        : "text-soft hover:text-white hover:bg-bg-hover"
                    }`}>{n.label}</Link>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}