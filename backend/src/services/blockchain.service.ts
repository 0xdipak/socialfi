import { ethers } from "ethers";
import { config } from "../config";

// ─── ABI fragments (only functions we call) ────────────────

const NFT_ABI = [
  "function mint(address to, string channelId, string channelName, uint256 subscribers) returns (uint256)",
  "function ownerOf(uint256 id) view returns (address)",
  "function tokensByOwner(address) view returns (uint256[])",
  "function totalSupply() view returns (uint256)",
  "event CreatorMinted(uint256 indexed tokenId, address indexed to, string channelId)",
];

const ORACLE_ABI = [
  "function updateScore(uint256 tokenId, uint256 score, uint256 monthlyRevenue)",
  "function batchUpdate(uint256[] ids, uint256[] scores, uint256[] revenues)",
  "function getData(uint256 id) view returns (tuple(uint256 score, uint256 monthlyRevenue, uint256 maxLoan, uint256 rate, uint256 updatedAt, bool verified))",
  "function isEligible(uint256 id, uint256 amount) view returns (bool)",
  "function calcRate(uint256 score) pure returns (uint256)",
  "function calcMaxLoan(uint256 score, uint256 monthly) pure returns (uint256)",
];

const VAULT_ABI = [
  "function createLoan(uint256 tokenId, uint256 principal, uint256 term) returns (uint256)",
  "function repay(uint256 loanId, uint256 amount)",
  "function getLoan(uint256 id) view returns (tuple(uint256 id, address borrower, uint256 tokenId, uint256 principal, uint256 rate, uint256 termMonths, uint256 totalRepaid, uint256 monthlyPayment, uint256 startTime, uint256 lastPaymentTime, uint8 status))",
  "function protocolStats() view returns (uint256, uint256, uint256, uint256)",
  "event LoanCreated(uint256 indexed id, address indexed borrower, uint256 tokenId, uint256 principal, uint256 rate, uint256 term)",
];

const POOL_ABI = [
  "function getPool(uint256 id) view returns (tuple(string name, uint256 totalDeposits, uint256 totalBorrowed, uint256 apyBps, uint8 tier))",
  "function totalTVL() view returns (uint256)",
  "function lenderBalance(address, uint256) view returns (uint256)",
  "function pendingYield(address, uint256) view returns (uint256)",
];

const USDC_ABI = [
  "function transfer(address to, uint256 amount) returns (bool)",
  "function balanceOf(address account) view returns (uint256)",
  "function mint(address to, uint256 amount)",
  "function approve(address spender, uint256 amount) returns (bool)",
];

export class BlockchainService {
  private provider: ethers.JsonRpcProvider;
  private signer: ethers.Wallet;
  private nft: ethers.Contract;
  private oracle: ethers.Contract;
  private vault: ethers.Contract;
  private pool: ethers.Contract;
  private usdc: ethers.Contract;

  constructor() {
    this.provider = new ethers.JsonRpcProvider(config.chain.rpc);
    this.signer   = new ethers.Wallet(config.chain.privateKey, this.provider);
    const c       = config.chain.contracts;
    this.nft      = new ethers.Contract(c.creatorNFT, NFT_ABI, this.signer);
    this.oracle   = new ethers.Contract(c.oracle, ORACLE_ABI, this.signer);
    this.vault    = new ethers.Contract(c.vault, VAULT_ABI, this.signer);
    this.pool     = new ethers.Contract(c.lendingPool, POOL_ABI, this.signer);
    this.usdc     = new ethers.Contract(c.usdc, USDC_ABI, this.signer);
  }

  // ── NFT ─────────────────────────────────

  async mintNFT(to: string, channelId: string, name: string, subs: number) {
    const tx = await this.nft.mint(to, channelId, name, subs);
    const rc = await tx.wait();
    const ev = rc.logs
      .map((l: any) => { try { return this.nft.interface.parseLog(l); } catch { return null; } })
      .find((e: any) => e?.name === "CreatorMinted");
    return { tokenId: Number(ev?.args?.tokenId ?? 0), txHash: rc.hash };
  }

  async tokensOf(address: string): Promise<number[]> {
    return (await this.nft.tokensByOwner(address)).map(Number);
  }

  async nftTotalSupply(): Promise<number> {
    return Number(await this.nft.totalSupply());
  }

  // ── Oracle ──────────────────────────────

  async updateScore(tokenId: number, score: number, monthlyUsd: number) {
    const rev = ethers.parseUnits(monthlyUsd.toFixed(6), 6);
    const tx  = await this.oracle.updateScore(tokenId, score, rev);
    return (await tx.wait()).hash;
  }

  async eligible(tokenId: number, amountUsd: number): Promise<boolean> {
    return this.oracle.isEligible(tokenId, ethers.parseUnits(amountUsd.toFixed(6), 6));
  }

  async creatorData(tokenId: number) {
    const d = await this.oracle.getData(tokenId);
    return {
      score:          Number(d.score),
      monthlyRevenue: +ethers.formatUnits(d.monthlyRevenue, 6),
      maxLoan:        +ethers.formatUnits(d.maxLoan, 6),
      rate:           Number(d.rate),
      verified:       d.verified,
    };
  }

  // ── Vault ───────────────────────────────

  async protocolStats() {
    const [issued, tvl, repaid, active] = await this.vault.protocolStats();
    return {
      totalLoans:  Number(issued),
      tvl:         +ethers.formatUnits(tvl, 6),
      totalRepaid: +ethers.formatUnits(repaid, 6),
      activeLoans: Number(active),
    };
  }

  // ── Pool ────────────────────────────────

  async poolTVL(): Promise<number> {
    return +ethers.formatUnits(await this.pool.totalTVL(), 6);
  }

  // ── USDC / Vault Funding ──────────────

  async vaultBalance(): Promise<number> {
    const bal = await this.usdc.balanceOf(config.chain.contracts.vault);
    return +ethers.formatUnits(bal, 6);
  }

  async poolBalance(): Promise<number> {
    const bal = await this.usdc.balanceOf(config.chain.contracts.lendingPool);
    return +ethers.formatUnits(bal, 6);
  }

  async deployerBalance(): Promise<number> {
    const bal = await this.usdc.balanceOf(this.signer.address);
    return +ethers.formatUnits(bal, 6);
  }

  /** Mint USDC to vault (deployer only — MockUSDC has public mint) */
  async fundVaultMint(amountUsd: number): Promise<string> {
    const amount = ethers.parseUnits(amountUsd.toFixed(6), 6);
    const tx = await this.usdc.mint(config.chain.contracts.vault, amount);
    const rc = await tx.wait();
    return rc.hash;
  }

  /** Transfer USDC from deployer to vault */
  async fundVaultTransfer(amountUsd: number): Promise<string> {
    const amount = ethers.parseUnits(amountUsd.toFixed(6), 6);
    const tx = await this.usdc.transfer(config.chain.contracts.vault, amount);
    const rc = await tx.wait();
    return rc.hash;
  }

  /** Mint USDC to any address (for testing) */
  async mintUSDC(to: string, amountUsd: number): Promise<string> {
    const amount = ethers.parseUnits(amountUsd.toFixed(6), 6);
    const tx = await this.usdc.mint(to, amount);
    const rc = await tx.wait();
    return rc.hash;
  }
}