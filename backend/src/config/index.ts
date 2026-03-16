import "dotenv/config";

export const config = {
  port:        +(process.env.PORT || 3001),
  env:         process.env.NODE_ENV || "development",
  jwtSecret:   process.env.JWT_SECRET || "dev-secret",
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:3000",

  db:    { url: process.env.DATABASE_URL! },
  redis: { url: process.env.REDIS_URL || "redis://localhost:6379" },

  google: {
    clientId:     process.env.GOOGLE_CLIENT_ID || "",
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    redirectUri:  process.env.GOOGLE_REDIRECT_URI || "http://localhost:3001/api/auth/youtube/callback",
  },

  chain: {
    rpc:        process.env.RPC_URL || "https://eth-rpc-testnet.polkadot.io",
    chainId:    +(process.env.CHAIN_ID || 420420417),
    privateKey: process.env.DEPLOYER_PRIVATE_KEY || "",
    contracts: {
      vault:       process.env.VAULT_ADDRESS || "",
      creatorNFT:  process.env.CREATOR_NFT_ADDRESS || "",
      oracle:      process.env.ORACLE_ADDRESS || "",
      lendingPool: process.env.LENDING_POOL_ADDRESS || "",
      sstkToken:   process.env.SSTK_TOKEN_ADDRESS || "",
      usdc:        process.env.USDC_ADDRESS || "",
    },
  },
} as const;
