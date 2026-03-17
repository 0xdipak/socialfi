# SocialFi — DeFi Lending Protocol for Social Media Creators

> Borrow stablecoins against your monetized Social media channels. Repay from ad revenue. Built on Polkadot Hub.

**Developer:** [@0xdipak](https://github.com/0xdipak)  
**Repository:** [github.com/0xdipak/socialfi](https://github.com/0xdipak/socialfi)

SocialFi is a decentralized lending protocol where Social media creators stake their ad revenue as collateral to borrow USDC. Lenders earn yield from creator loan interest across risk-tiered pools. The protocol uses AI credit scoring, Creator NFTs, and on-chain oracle updates — all deployed on Polkadot Hub TestNet.

Here we will demonstrate youtube channel.

---

## Table of Contents

- [How It Works](#how-it-works)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Smart Contracts](#smart-contracts)
- [Credit Scoring Engine](#credit-scoring-engine)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Environment Variables](#environment-variables)
- [Running Locally](#running-locally)
- [Deploying Contracts](#deploying-contracts)
- [Contributing](#contributing)
- [License](#license)

---

## How It Works

### For Borrowers (YouTube Creators)

1. **Connect Wallet** — MetaMask on Polkadot Hub TestNet (Chain ID: 420420417)
2. **Sign In** — Sign a message to authenticate with the backend (gasless)
3. **Connect YouTube** — Google OAuth grants read-only access to YouTube Analytics
4. **Get Scored** — AI engine analyzes 5 factors and produces a Creator Score (0-100)
5. **Receive NFT** — If score ≥ 60, a CreatorNFT is auto-minted to your wallet
6. **Configure Loan** — Choose amount ($500–max) and term (3/6/9/12 months)
7. **Approve & Borrow** — Approve USDC → `vault.createLoan()` on-chain → USDC received
8. **Repay Monthly** — Approve USDC → `vault.repay()` → track progress on dashboard

### For Lenders

1. **Connect Wallet** → Choose a pool (Stable 7.2% / Growth 11.8% / Alpha 16.5% APY)
2. **Earn Yield** — Interest from creator loan repayments distributed to pool depositors

### Score Tiers

| Tier | Score | APR | Max LTV |
|------|-------|-----|---------|
| Premium | 90-100 | 8.0% | 50% |
| Standard | 75-89 | 10.5% | 40% |
| Basic | 60-74 | 13.0% | 30% |
| Ineligible | <60 | — | — |

---

## Architecture

```
┌──────────────┐     ┌──────────────────┐     ┌──────────────────────┐
│   Frontend   │────▶│   Backend API    │────▶│  Polkadot Hub Chain  │
│  Next.js 14  │     │  Express + TS    │     │  Smart Contracts     │
│  RainbowKit  │     │  Prisma + PG     │     │  (Foundry/Solidity)  │
│  wagmi/viem  │     │  YouTube API     │     │                      │
│  framer-motion│     │  Credit Engine   │     │  CreatorNFT          │
└──────────────┘     │  BullMQ Jobs     │     │  ScoreOracle         │
                     └──────────────────┘     │  SocialStakeVault    │
                              │               │  LendingPool         │
                     ┌──────────────────┐     │  SSTKToken           │
                     │   PostgreSQL     │     │  MockUSDC            │
                     │   Redis (opt)    │     └──────────────────────┘
                     └──────────────────┘
```

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Blockchain | Polkadot Hub TestNet (EVM, Chain ID 420420417) |
| Smart Contracts | Solidity 0.8.28, Foundry (forge/cast) |
| Backend | Node.js, Express, TypeScript, Prisma ORM |
| Database | PostgreSQL |
| Job Queue | BullMQ + Redis (optional, falls back to setInterval) |
| Frontend | Next.js 14 (App Router), React 18, TypeScript |
| Wallet | RainbowKit v2, wagmi v2, viem |
| Animations | framer-motion |
| Styling | Tailwind CSS (custom dark theme, glass morphism) |
| YouTube API | Google OAuth 2.0, YouTube Data API v3, YouTube Analytics API |
| Auth | JWT + SIWE (Sign-In With Ethereum) pattern |

---

## Smart Contracts

All contracts deployed on **Polkadot Hub TestNet** (`https://eth-rpc-testnet.polkadot.io`):

| Contract | Description |
|----------|-------------|
| **CreatorNFT** | ERC-721 — one NFT per YouTube channel, lockable as collateral |
| **CreatorScoreOracle** | On-chain credit scores with 3 tiers (Premium/Standard/Basic) |
| **SocialStakeVault** | Core lending vault — create loans, repay, default, liquidate |
| **LendingPool** | 3 risk-tiered pools (Stable/Growth/Alpha) for lender deposits |
| **SSTKToken** | ERC-20 governance token (100M max supply) |
| **LoanMath** | Shared math library for interest calculations |
| **MockUSDC** | Test stablecoin — anyone can mint, 6 decimals |


## Credit Scoring Engine

The AI credit scoring engine analyzes 5 factors from YouTube Analytics data:

| Factor | Weight | What It Measures |
|--------|--------|------------------|
| Revenue Stability | 30% | Coefficient of variation in monthly revenue |
| Revenue Growth | 20% | Month-over-month growth trend |
| Channel Strength | 20% | Subscriber count and engagement metrics |
| Niche CPM | 15% | Average CPM (cost per mille) of content niche |
| Data Longevity | 15% | Months of monetization history available |

**Output:** Creator Score 0-100, tier classification, max loan amount, and interest rate.

---

## Prerequisites

- **Node.js** ≥ 18
- **PostgreSQL** (local or Docker)
- **Foundry** (nightly build required for Polkadot Hub)
- **Git**
- **Google Cloud Console** project with YouTube Data API v3 and YouTube Analytics API enabled
- **WalletConnect/Reown** project ID from [cloud.reown.com](https://cloud.reown.com)
- **MetaMask** with Polkadot Hub TestNet configured
- **PAS tokens** from [faucet.polkadot.io](https://faucet.polkadot.io) for gas

### Polkadot Hub TestNet Config (for MetaMask)

| Field | Value |
|-------|-------|
| Network Name | Polkadot Hub TestNet |
| RPC URL | `https://eth-rpc-testnet.polkadot.io` |
| Chain ID | `420420417` |
| Currency Symbol | `PAS` |
| Block Explorer | `https://blockscout-testnet.polkadot.io` |

---

## Installation

### 1. Clone the repository

```bash
git clone https://github.com/0xdipak/socialfi.git
cd socialfi
```

### 2. Install Foundry (nightly)

```bash
curl -L https://foundry.paradigm.xyz | bash
foundryup --install nightly
```

### 3. Install contract dependencies

```bash
cd contracts
forge install foundry-rs/forge-std
cd ..
```

### 4. Install backend dependencies

```bash
cd backend
npm install
npx prisma generate
cd ..
```

### 5. Install frontend dependencies

```bash
cd frontend
npm install
cd ..
```

### 6. Start PostgreSQL

Using Docker:
```bash
docker run -d --name socialfi-db \
  -e POSTGRES_USER=socialfi \
  -e POSTGRES_PASSWORD=socialfi \
  -e POSTGRES_DB=socialfi \
  -p 5432:5432 postgres:16-alpine
```

Or use an existing PostgreSQL instance.

### 7. Run database migrations

```bash
cd backend
npx prisma migrate dev --name init
cd ..
```

---

## Environment Variables

### Backend (`backend/.env`)

```env
# Server
PORT=3001
NODE_ENV=development
JWT_SECRET=your-random-secret-here
FRONTEND_URL=http://localhost:3000

# Database
DATABASE_URL=postgresql://socialfi:socialfi@localhost:5432/socialfi

# Redis (optional — leave empty to use setInterval fallback)
# REDIS_URL=redis://localhost:6379

# Google OAuth (required for YouTube)
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-your-secret
GOOGLE_REDIRECT_URI=http://localhost:3001/api/auth/youtube/callback

# Blockchain
RPC_URL=https://eth-rpc-testnet.polkadot.io
CHAIN_ID=420420417
DEPLOYER_PRIVATE_KEY=your-deployer-private-key

# Contract Addresses (fill after deployment)
VAULT_ADDRESS=0x...
CREATOR_NFT_ADDRESS=0x...
ORACLE_ADDRESS=0x...
LENDING_POOL_ADDRESS=0x...
SSTK_TOKEN_ADDRESS=0x...
USDC_ADDRESS=0x...
```

### Frontend (`frontend/.env.local`)

```env
NEXT_PUBLIC_API_URL=http://localhost:3001/api
NEXT_PUBLIC_CHAIN_ID=420420417
NEXT_PUBLIC_POLKADOT_HUB_RPC=https://eth-rpc-testnet.polkadot.io
NEXT_PUBLIC_WALLETCONNECT_ID=your-reown-project-id

# Contract Addresses (same as backend)
NEXT_PUBLIC_VAULT_ADDRESS=0x...
NEXT_PUBLIC_CREATOR_NFT_ADDRESS=0x...
NEXT_PUBLIC_ORACLE_ADDRESS=0x...
NEXT_PUBLIC_LENDING_POOL_ADDRESS=0x...
NEXT_PUBLIC_USDC_ADDRESS=0x...
```

### Contracts (`contracts/.env`)

```env
PRIVATE_KEY=your-deployer-private-key
RPC_URL=https://eth-rpc-testnet.polkadot.io
```

### Google OAuth Setup

1. Go to [console.cloud.google.com](https://console.cloud.google.com)
2. Create a project → Enable **YouTube Data API v3** and **YouTube Analytics API**
3. **OAuth consent screen** → External → Add your Gmail as test user → Publish app
4. **Credentials** → Create OAuth 2.0 Client ID → Web application
5. Add authorized redirect URI: `http://localhost:3001/api/auth/youtube/callback`
6. Copy Client ID and Client Secret to backend `.env`

---

## Running Locally

### Terminal 1 — Backend

```bash
cd backend
npm run dev
```

Server starts at `http://localhost:3001`. Health check: `http://localhost:3001/health`

### Terminal 2 — Frontend

```bash
cd frontend
npm run dev
```

Opens at `http://localhost:3000`

### Verify everything works

```bash
# Backend health
curl http://localhost:3001/health

# Protocol stats
curl http://localhost:3001/api/stats

# Pools
curl http://localhost:3001/api/pools
```

---

## Deploying Contracts

### 1. Deploy MockUSDC (test stablecoin)

```bash
cd contracts
source .env
forge script script/DeployMockUSDC.s.sol \
  --chain-id 420420417 \
  --rpc-url https://eth-rpc-testnet.polkadot.io \
  --private-key $PRIVATE_KEY \
  --broadcast
```

Note the MockUSDC address, then update `Deploy.s.sol` with it.

### 2. Deploy all contracts

```bash
forge script script/Deploy.s.sol \
  --chain-id 420420417 \
  --rpc-url https://eth-rpc-testnet.polkadot.io \
  --private-key $PRIVATE_KEY \
  --broadcast
```

### 3. Update `.env` files

Copy all deployed addresses into `backend/.env` and `frontend/.env.local`.

### 4. Mint test USDC to your wallet

```bash
cast send <USDC_ADDRESS> "mint(address,uint256)" <YOUR_WALLET> 100000000000 \
  --rpc-url https://eth-rpc-testnet.polkadot.io \
  --private-key $PRIVATE_KEY
```

This mints 100,000 USDC (6 decimals) to your wallet.

### 5. Verify contracts on Blockscout

```bash
forge verify-contract <CONTRACT_ADDRESS> src/<Contract>.sol:<ContractName> \
  --chain-id 420420417 \
  --verifier blockscout \
  --verifier-url https://blockscout-testnet.polkadot.io/api/
```

---

## Testing

### Smart Contract Tests

```bash
cd contracts
forge test -vvv
```

### Backend

```bash
cd backend
# Manual API testing
curl -X POST http://localhost:3001/api/auth/wallet \
  -H "Content-Type: application/json" \
  -d '{"address":"0x123","message":"test","signature":"0x456"}'
```

### Frontend

```bash
cd frontend
npm run build  # Check for TypeScript errors
```

---

## User Flows

### Borrower Flow

```
Connect Wallet → Sign Message (SIWE)
       ↓
Connect YouTube (Google OAuth redirect)
       ↓
Google callback → Creator saved in DB
       ↓
POST /api/creator/score
  → YouTube Analytics fetched
  → 5-factor AI scoring
  → Score saved to DB
  → CreatorNFT auto-minted (if score ≥ 60)
  → Oracle updated on-chain
       ↓
  Score < 60? → "Not Eligible" screen with tips
  Score ≥ 60? → Loan configurator
       ↓
Configure: amount ($500–max), term (3/6/9/12 mo)
       ↓
Approve USDC → vault.createLoan() on-chain
       ↓
Loan saved to DB → Dashboard shows loan
       ↓
Monthly: Approve USDC → vault.repay() on-chain
```




---

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---

## License

MIT License — see [LICENSE](LICENSE) for details.

---

## Links

- **GitHub**: [github.com/0xdipak/socialfi](https://github.com/0xdipak/socialfi)
- **Developer**: [@0xdipak](https://github.com/0xdipak)
- **Explorer**: [blockscout-testnet.polkadot.io](https://blockscout-testnet.polkadot.io)
- **Faucet**: [faucet.polkadot.io](https://faucet.polkadot.io)
- **RPC**: `https://eth-rpc-testnet.polkadot.io`
- **Reown (WalletConnect)**: [cloud.reown.com](https://cloud.reown.com)
- **Google Cloud Console**: [console.cloud.google.com](https://console.cloud.google.com)

---

Built by [@0xdipak](https://github.com/0xdipak) with love on Polkadot Hub 🩷