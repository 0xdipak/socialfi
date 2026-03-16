import type { Metadata } from "next";
import { Web3Provider } from "../providers/Web3Provider";
import { Navbar } from "../components/ui/Navbar";
import "../styles/globals.css";

export const metadata: Metadata = {
  title: "SocialFi | DeFi Lending for YouTube Creators",
  description: "Borrow crypto against your monetized YouTube channel. Built on Polkadot Hub.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="bg-bg text-white antialiased min-h-screen">
        <Web3Provider>
          <Navbar />
          {children}
        </Web3Provider>
      </body>
    </html>
  );
}
