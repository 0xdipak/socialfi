import { useWriteContract, useWaitForTransactionReceipt, useReadContract } from "wagmi";
import { parseUnits, formatUnits } from "viem";
import { CONTRACTS, VAULT_ABI, POOL_ABI, USDC_ABI, NFT_ABI } from "../constants/contracts";

// ─── Read USDC Balance ──────────────────────────
export function useUSDCBalance(address?: `0x${string}`) {
  const { data, isLoading, refetch } = useReadContract({
    address: CONTRACTS.usdc,
    abi: USDC_ABI,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
  });
  return { balance: data ? Number(formatUnits(data, 6)) : 0, isLoading, refetch };
}

// ─── Read USDC Allowance ────────────────────────
export function useUSDCAllowance(owner?: `0x${string}`, spender?: `0x${string}`) {
  const { data, refetch } = useReadContract({
    address: CONTRACTS.usdc,
    abi: USDC_ABI,
    functionName: "allowance",
    args: owner && spender ? [owner, spender] : undefined,
  });
  return { allowance: data ? Number(formatUnits(data, 6)) : 0, refetch };
}

// ─── Approve USDC ───────────────────────────────
export function useApproveUSDC() {
  const { writeContractAsync, data: hash, isPending } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({ hash });

  const approve = async (spender: `0x${string}`, amountUsd: number) => {
    return writeContractAsync({
      address: CONTRACTS.usdc,
      abi: USDC_ABI,
      functionName: "approve",
      args: [spender, parseUnits(amountUsd.toString(), 6)],
    });
  };

  return { approve, hash, isPending, confirming, isSuccess };
}

// ─── Create Loan On-Chain ───────────────────────
export function useCreateLoan() {
  const { writeContractAsync, data: hash, isPending } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({ hash });

  const createLoan = async (tokenId: number, principalUsd: number, termMonths: number) => {
    return writeContractAsync({
      address: CONTRACTS.vault,
      abi: VAULT_ABI,
      functionName: "createLoan",
      args: [BigInt(tokenId), parseUnits(principalUsd.toString(), 6), BigInt(termMonths)],
    });
  };

  return { createLoan, hash, isPending, confirming, isSuccess };
}

// ─── Repay Loan On-Chain ────────────────────────
export function useRepayLoan() {
  const { writeContractAsync, data: hash, isPending } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({ hash });

  const repay = async (loanId: number, amountUsd: number) => {
    return writeContractAsync({
      address: CONTRACTS.vault,
      abi: VAULT_ABI,
      functionName: "repay",
      args: [BigInt(loanId), parseUnits(amountUsd.toString(), 6)],
    });
  };

  return { repay, hash, isPending, confirming, isSuccess };
}

// ─── Deposit to Lending Pool ────────────────────
export function useDepositPool() {
  const { writeContractAsync, data: hash, isPending } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({ hash });

  const deposit = async (poolId: number, amountUsd: number) => {
    return writeContractAsync({
      address: CONTRACTS.pool,
      abi: POOL_ABI,
      functionName: "deposit",
      args: [BigInt(poolId), parseUnits(amountUsd.toString(), 6)],
    });
  };

  return { deposit, hash, isPending, confirming, isSuccess };
}

// ─── Withdraw from Lending Pool ─────────────────
export function useWithdrawPool() {
  const { writeContractAsync, data: hash, isPending } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({ hash });

  const withdraw = async (poolId: number, amountUsd: number) => {
    return writeContractAsync({
      address: CONTRACTS.pool,
      abi: POOL_ABI,
      functionName: "withdraw",
      args: [BigInt(poolId), parseUnits(amountUsd.toString(), 6)],
    });
  };

  return { withdraw, hash, isPending, confirming, isSuccess };
}