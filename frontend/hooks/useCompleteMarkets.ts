"use client";

import { useReadContract, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { CONTRACTS, COMPLETE_MARKETS_ABI, ERC20_ABI, API_BASE_URL } from "@/lib/contracts";
import { parseEther, formatEther } from "viem";

// Read market info
export function useMarketInfo(marketId: number | undefined) {
    const { data: market, refetch } = useReadContract({
        address: CONTRACTS.COMPLETE_MARKETS as `0x${string}`,
        abi: COMPLETE_MARKETS_ABI,
        functionName: "markets",
        args: marketId !== undefined ? [BigInt(marketId)] : undefined,
        query: {
            enabled: marketId !== undefined,
        },
    });

    const { data: tokens } = useReadContract({
        address: CONTRACTS.COMPLETE_MARKETS as `0x${string}`,
        abi: COMPLETE_MARKETS_ABI,
        functionName: "marketTokens",
        args: marketId !== undefined ? [BigInt(marketId)] : undefined,
        query: {
            enabled: marketId !== undefined,
        },
    });

    if (!market) {
        return {
            market: null,
            tokens: null,
            refetch,
        };
    }

    return {
        market: {
            marketId: Number(market.marketId),
            description: market.description,
            feedId: market.feedId,
            targetPrice: formatEther(market.targetPrice),
            resolutionTime: Number(market.resolutionTime),
            isResolved: market.isResolved,
            outcome: market.outcome,
            totalYesCollateral: formatEther(market.totalYesCollateral),
            totalNoCollateral: formatEther(market.totalNoCollateral),
            creator: market.creator,
        },
        tokens: tokens
            ? {
                  yesToken: tokens.yesToken,
                  noToken: tokens.noToken,
              }
            : null,
        refetch,
    };
}

// Read user position for a market
export function useUserPosition(marketId: number | undefined, address: `0x${string}` | undefined) {
    const { data: yesShares, refetch: refetchYes } = useReadContract({
        address: CONTRACTS.COMPLETE_MARKETS as `0x${string}`,
        abi: COMPLETE_MARKETS_ABI,
        functionName: "yesShares",
        args: address && marketId !== undefined ? [address, BigInt(marketId)] : undefined,
        query: {
            enabled: !!address && marketId !== undefined,
        },
    });

    const { data: noShares, refetch: refetchNo } = useReadContract({
        address: CONTRACTS.COMPLETE_MARKETS as `0x${string}`,
        abi: COMPLETE_MARKETS_ABI,
        functionName: "noShares",
        args: address && marketId !== undefined ? [address, BigInt(marketId)] : undefined,
        query: {
            enabled: !!address && marketId !== undefined,
        },
    });

    const refetch = () => {
        refetchYes();
        refetchNo();
    };

    return {
        yesShares: yesShares ? formatEther(yesShares) : "0",
        noShares: noShares ? formatEther(noShares) : "0",
        refetch,
    };
}

// Read FXRP balance
export function useFxrpBalance(address: `0x${string}` | undefined) {
    const { data, refetch } = useReadContract({
        address: CONTRACTS.FXRP as `0x${string}`,
        abi: ERC20_ABI,
        functionName: "balanceOf",
        args: address ? [address] : undefined,
        query: {
            enabled: !!address,
        },
    });

    return {
        balance: data ? formatEther(data) : "0",
        refetch,
    };
}

// Place bet
export function usePlaceBet() {
    const { writeContract, data: hash, isPending, error } = useWriteContract();

    const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
        hash,
    });

    const placeBet = (marketId: number, isYes: boolean, amount: string) => {
        writeContract({
            address: CONTRACTS.COMPLETE_MARKETS as `0x${string}`,
            abi: COMPLETE_MARKETS_ABI,
            functionName: "placeBet",
            args: [BigInt(marketId), isYes, parseEther(amount)],
        });
    };

    return { placeBet, isPending, isConfirming, isSuccess, error, hash };
}

// Approve FXRP spending
export function useApprove() {
    const { writeContract, data: hash, isPending, error } = useWriteContract();

    const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
        hash,
    });

    const approve = (amount: string) => {
        writeContract({
            address: CONTRACTS.FXRP as `0x${string}`,
            abi: ERC20_ABI,
            functionName: "approve",
            args: [CONTRACTS.COMPLETE_MARKETS as `0x${string}`, parseEther(amount)],
        });
    };

    return { approve, isPending, isConfirming, isSuccess, error, hash };
}

// Redeem shares
export function useRedeemShares() {
    const { writeContract, data: hash, isPending, error } = useWriteContract();

    const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
        hash,
    });

    const redeemShares = (marketId: number, shares: string) => {
        writeContract({
            address: CONTRACTS.COMPLETE_MARKETS as `0x${string}`,
            abi: COMPLETE_MARKETS_ABI,
            functionName: "redeemShares",
            args: [BigInt(marketId), parseEther(shares)],
        });
    };

    return { redeemShares, isPending, isConfirming, isSuccess, error, hash };
}

// API Functions
export async function fetchMarkets() {
    const response = await fetch(`${API_BASE_URL}/api/markets`);
    if (!response.ok) {
        throw new Error("Failed to fetch markets");
    }
    const data = await response.json();
    return data.markets || [];
}

export async function fetchMarket(marketId: number) {
    const response = await fetch(`${API_BASE_URL}/api/markets/${marketId}`);
    if (!response.ok) {
        throw new Error("Failed to fetch market");
    }
    return await response.json();
}

export async function createMarket(description: string, feedId: string, targetPrice: string, resolutionTime: number) {
    const response = await fetch(`${API_BASE_URL}/api/markets/create`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            description,
            feedId,
            targetPrice,
            resolutionTime,
        }),
    });
    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to create market");
    }
    return await response.json();
}

export async function placeBetViaAPI(marketId: number, isYes: boolean, collateralAmount: string, userAddress: string) {
    const response = await fetch(`${API_BASE_URL}/api/markets/${marketId}/bet`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            isYes,
            collateralAmount,
            userAddress,
        }),
    });
    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to place bet");
    }
    return await response.json();
}

export async function resolveMarket(marketId: number) {
    const response = await fetch(`${API_BASE_URL}/api/markets/${marketId}/resolve`, {
        method: "POST",
    });
    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to resolve market");
    }
    return await response.json();
}

