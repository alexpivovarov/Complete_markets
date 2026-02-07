"use client";

import { useReadContract, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { CONTRACTS, PREDICTION_MARKET_ABI, ERC20_ABI } from "@/lib/contracts";
import { parseEther, formatEther } from "viem";

// Read market info
export function useMarketInfo() {
    const { data: symbol } = useReadContract({
        address: CONTRACTS.PREDICTION_MARKET as `0x${string}`,
        abi: PREDICTION_MARKET_ABI,
        functionName: "symbol",
    });

    const { data: targetPrice } = useReadContract({
        address: CONTRACTS.PREDICTION_MARKET as `0x${string}`,
        abi: PREDICTION_MARKET_ABI,
        functionName: "targetPrice",
    });

    const { data: expiration } = useReadContract({
        address: CONTRACTS.PREDICTION_MARKET as `0x${string}`,
        abi: PREDICTION_MARKET_ABI,
        functionName: "expiration",
    });

    const { data: resolved } = useReadContract({
        address: CONTRACTS.PREDICTION_MARKET as `0x${string}`,
        abi: PREDICTION_MARKET_ABI,
        functionName: "resolved",
    });

    const { data: outcome } = useReadContract({
        address: CONTRACTS.PREDICTION_MARKET as `0x${string}`,
        abi: PREDICTION_MARKET_ABI,
        functionName: "outcome",
    });

    return {
        symbol: symbol,
        targetPrice: targetPrice ? formatEther(targetPrice) : undefined,
        expiration: expiration ? new Date(Number(expiration) * 1000) : undefined,
        resolved: resolved,
        outcome: outcome,
    };
}

// Read user position
export function useUserPosition(address: `0x${string}` | undefined) {
    const { data, refetch } = useReadContract({
        address: CONTRACTS.PREDICTION_MARKET as `0x${string}`,
        abi: PREDICTION_MARKET_ABI,
        functionName: "getMyPosition",
        args: address ? [address] : undefined,
        query: {
            enabled: !!address,
        },
    });

    const position = data as [bigint, bigint] | undefined;

    return {
        yesBalance: position ? formatEther(position[0]) : "0",
        noBalance: position ? formatEther(position[1]) : "0",
        refetch,
    };
}

// Read pool liquidity
export function usePoolLiquidity() {
    const { data: yesBalance } = useReadContract({
        address: CONTRACTS.PREDICTION_MARKET as `0x${string}`,
        abi: PREDICTION_MARKET_ABI,
        functionName: "yesBalances",
        args: [CONTRACTS.PREDICTION_MARKET as `0x${string}`],
    });

    const { data: noBalance } = useReadContract({
        address: CONTRACTS.PREDICTION_MARKET as `0x${string}`,
        abi: PREDICTION_MARKET_ABI,
        functionName: "noBalances",
        args: [CONTRACTS.PREDICTION_MARKET as `0x${string}`],
    });

    return {
        yesLiquidity: yesBalance ? formatEther(yesBalance) : "0",
        noLiquidity: noBalance ? formatEther(noBalance) : "0",
    };
}

// Read FXRP balance
export function useFxrpBalance(address: `0x${string}` | undefined) {
    const { data, refetch } = useReadContract({
        address: CONTRACTS.MOCK_FXRP as `0x${string}`,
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

// Buy outcome tokens
export function useBuy() {
    const { writeContract, data: hash, isPending, error } = useWriteContract();

    const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
        hash,
    });

    const buy = (isYes: boolean, amount: string, minTokens: string = "0") => {
        writeContract({
            address: CONTRACTS.PREDICTION_MARKET as `0x${string}`,
            abi: PREDICTION_MARKET_ABI,
            functionName: "buy",
            args: [isYes, parseEther(amount), parseEther(minTokens)],
        });
    };

    return { buy, isPending, isConfirming, isSuccess, error, hash };
}

// Sell outcome tokens
export function useSell() {
    const { writeContract, data: hash, isPending, error } = useWriteContract();

    const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
        hash,
    });

    const sell = (isYes: boolean, amount: string, minCollateral: string = "0") => {
        writeContract({
            address: CONTRACTS.PREDICTION_MARKET as `0x${string}`,
            abi: PREDICTION_MARKET_ABI,
            functionName: "sell",
            args: [isYes, parseEther(amount), parseEther(minCollateral)],
        });
    };

    return { sell, isPending, isConfirming, isSuccess, error, hash };
}

// Approve FXRP spending
export function useApprove() {
    const { writeContract, data: hash, isPending, error } = useWriteContract();

    const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
        hash,
    });

    const approve = (amount: string) => {
        writeContract({
            address: CONTRACTS.MOCK_FXRP as `0x${string}`,
            abi: ERC20_ABI,
            functionName: "approve",
            args: [CONTRACTS.PREDICTION_MARKET as `0x${string}`, parseEther(amount)],
        });
    };

    return { approve, isPending, isConfirming, isSuccess, error, hash };
}

// Claim winnings
export function useClaim() {
    const { writeContract, data: hash, isPending, error } = useWriteContract();

    const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
        hash,
    });

    const claim = () => {
        writeContract({
            address: CONTRACTS.PREDICTION_MARKET as `0x${string}`,
            abi: PREDICTION_MARKET_ABI,
            functionName: "claim",
        });
    };

    return { claim, isPending, isConfirming, isSuccess, error, hash };
}
