"use client";

import { createContext, useContext, useEffect, useState, useCallback, useRef, ReactNode } from "react";
import { useAccount, useSignMessage, useDisconnect } from "wagmi";
import { api } from "../services/api";

interface AuthState {
  authed: boolean;
  userId: string | null;
  wallet: string | null;
  signing: boolean;
}

const AuthContext = createContext<AuthState>({
  authed: false,
  userId: null,
  wallet: null,
  signing: false,
});

export const useAuth = () => useContext(AuthContext);

// Check if existing token is valid for this address
function getValidToken(address: string): { userId: string; wallet: string } | null {
  try {
    const token = localStorage.getItem("ss_token");
    if (!token) return null;
    const payload = JSON.parse(atob(token.split(".")[1]));
    if (payload.wallet?.toLowerCase() === address.toLowerCase()) {
      // Check expiry
      if (payload.exp && payload.exp * 1000 < Date.now()) {
        localStorage.removeItem("ss_token");
        return null;
      }
      return { userId: payload.userId, wallet: payload.wallet };
    }
    // Different wallet — clear
    localStorage.removeItem("ss_token");
    return null;
  } catch {
    localStorage.removeItem("ss_token");
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { address, isConnected } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const { disconnect } = useDisconnect();
  const [authed, setAuthed] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [wallet, setWallet] = useState<string | null>(null);
  const [signing, setSigning] = useState(false);

  // Track which address we already attempted sign-in for (persists across renders)
  const attemptedRef = useRef<string | null>(null);
  // Track if this is initial mount (avoid clearing token during SSR hydration)
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
  }, []);

  // Main auth check
  useEffect(() => {
    if (!isConnected || !address) {
      // Only clear auth state, NOT the token — token stays for reconnect
      setAuthed(false);
      setUserId(null);
      setWallet(null);
      return;
    }

    // Check for existing valid token
    const existing = getValidToken(address);
    if (existing) {
      setAuthed(true);
      setUserId(existing.userId);
      setWallet(existing.wallet);
      attemptedRef.current = address;
      return;
    }

    // No valid token and haven't attempted this address yet — auto sign in
    if (attemptedRef.current !== address) {
      autoSignIn(address);
    }
  }, [isConnected, address]);

  const autoSignIn = useCallback(async (addr: string) => {
    attemptedRef.current = addr;
    setSigning(true);
    try {
      const message = `Sign in to SocialFi\n\nWallet: ${addr}\nTimestamp: ${Date.now()}`;
      const signature = await signMessageAsync({ message });
      const res = await api.authWallet(addr, message, signature);
      setAuthed(true);
      setUserId(res.user.id);
      setWallet(addr.toLowerCase());
      console.log("[auth] Signed in:", addr.slice(0, 10));
    } catch (e: any) {
      console.warn("[auth] Sign-in rejected:", e.message);
      disconnect();
      setAuthed(false);
    } finally {
      setSigning(false);
    }
  }, [signMessageAsync, disconnect]);

  // Only clear token on explicit disconnect (not hydration flicker)
  useEffect(() => {
    if (mountedRef.current && !isConnected && wallet) {
      localStorage.removeItem("ss_token");
      setAuthed(false);
      setUserId(null);
      setWallet(null);
      attemptedRef.current = null;
    }
  }, [isConnected]);

  return (
    <AuthContext.Provider value={{ authed, userId, wallet, signing }}>
      {children}
    </AuthContext.Provider>
  );
}