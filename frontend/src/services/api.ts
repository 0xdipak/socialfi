const BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";

async function req<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const token = typeof window !== "undefined" ? localStorage.getItem("ss_token") : null;
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...opts.headers,
    },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  authWallet: (address: string, message: string, signature: string) =>
    req<{ token: string; user: any }>("/auth/wallet", {
      method: "POST", body: JSON.stringify({ address, message, signature }),
    }).then((d) => { if (typeof window !== "undefined") localStorage.setItem("ss_token", d.token); return d; }),

  youtubeAuthUrl: () => req<{ authUrl: string }>("/auth/youtube"),

  // Check if YouTube is already connected
  creatorStatus: () => req<{
    connected: boolean; channelId?: string; channelName?: string;
    thumbnailUrl?: string; subscribers?: number; creatorScore?: number;
    isVerified?: boolean; hasScore?: boolean;
  }>("/creator/status"),

  // Disconnect YouTube (blocked if active loans)
  disconnectYouTube: () => req<{ success: boolean; message: string }>("/creator/disconnect", { method: "POST" }),

  creatorProfile: () => req<any>("/creator/profile"),
  calcScore:      () => req<{ score: any }>("/creator/score", { method: "POST" }),
  mintNFT:        (channelId: string, channelName: string, subscribers: number) =>
    req<{ tokenId: number; txHash: string }>("/creator/mint-nft", {
      method: "POST", body: JSON.stringify({ channelId, channelName, subscribers }),
    }),
  createLoan: (tokenId: number, principal: number, termMonths: number) =>
    req<any>("/loans/create", { method: "POST", body: JSON.stringify({ tokenId, principal, termMonths }) }),
  repayLoan: (loanId: string, amount: number, txHash?: string) =>
    req<any>(`/loans/${loanId}/repay`, { method: "POST", body: JSON.stringify({ amount, txHash }) }),
  getLoans:   () => req<{ loans: any[] }>("/loans"),
  getPools:   () => req<{ pools: any[] }>("/pools"),
  stats:      () => req<any>("/stats"),
  creators:   (page = 1) => req<{ creators: any[]; total: number }>(`/explore/creators?page=${page}`),
};