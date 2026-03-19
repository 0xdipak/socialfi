"use client";

import { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WagmiProvider, createConfig, http } from "wagmi";
import { type Chain } from "wagmi/chains";
import { RainbowKitProvider, darkTheme } from "@rainbow-me/rainbowkit";
import { connectorsForWallets } from "@rainbow-me/rainbowkit";
import { metaMaskWallet, walletConnectWallet, rainbowWallet } from "@rainbow-me/rainbowkit/wallets";
import { AuthProvider } from "./AuthProvider";
import "@rainbow-me/rainbowkit/styles.css";

const polkadotHubTestnet: Chain = {
  id: 420420417,
  name: "Polkadot Hub TestNet",
  nativeCurrency: { name: "PAS", symbol: "PAS", decimals: 18 },
  rpcUrls: { default: { http: ["https://services.polkadothub-rpc.com/testnet"] } },
  blockExplorers: {
    default: { name: "Blockscout", url: "https://blockscout-testnet.polkadot.io" },
  },
  testnet: true,
  fees: {
    defaultPriorityFee: () => BigInt(0),
  } as any,
};

const connectors = connectorsForWallets(
  [{ groupName: "Connect", wallets: [metaMaskWallet, rainbowWallet, walletConnectWallet] }],
  { appName: "SocialFi", projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_ID || "demo" },
);

const rpcUrl = process.env.NEXT_PUBLIC_POLKADOT_HUB_RPC || "https://eth-rpc-testnet.polkadot.io";

const wagmiConfig = createConfig({
  connectors,
  chains: [polkadotHubTestnet],
  transports: {
    [polkadotHubTestnet.id]: http(rpcUrl, {
      batch: false,
      retryCount: 3,
      retryDelay: 1000,
      timeout: 60_000,
    }),
  },
  ssr: true,
});

const qc = new QueryClient();

export function Web3Provider({ children }: { children: ReactNode }) {
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={qc}>
        <RainbowKitProvider
          theme={darkTheme({
            accentColor: "#E6007A",
            accentColorForeground: "white",
            borderRadius: "large",
            overlayBlur: "small",
          })}
          initialChain={polkadotHubTestnet}
        >
          <AuthProvider>
            {children}
          </AuthProvider>
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}