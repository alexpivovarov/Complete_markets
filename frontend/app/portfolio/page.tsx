"use client";

import { useState, useEffect } from "react";
import { useAccount } from "wagmi";
import { useFxrpBalance, useRedeemShares, useUserPosition, useMarketInfo } from "@/hooks/useCompleteMarkets";
import { useReadContract } from "wagmi";
import { CONTRACTS, COMPLETE_MARKETS_ABI } from "@/lib/contracts";
import { formatEther, parseEther } from "viem";
import Link from "next/link";

interface UserBet {
    marketId: number;
    description: string;
    targetPrice: string;
    resolutionTime: number;
    isResolved: boolean;
    outcome: boolean | null;
    yesShares: string;
    noShares: string;
    totalYesCollateral: string;
    totalNoCollateral: string;
}

export default function PortfolioPage() {
    const { address, isConnected } = useAccount();
    const { balance: fxrpBalance } = useFxrpBalance(address);
    const { redeemShares, isPending: isRedeeming, isSuccess: redeemSuccess } = useRedeemShares();
    const [userBets, setUserBets] = useState<UserBet[]>([]);
    const [loading, setLoading] = useState(true);
    const [redeemAmount, setRedeemAmount] = useState<{ marketId: number; amount: string } | null>(null);

    // Fetch market count
    const { data: marketCount, refetch: refetchMarketCount } = useReadContract({
        address: CONTRACTS.COMPLETE_MARKETS as `0x${string}`,
        abi: COMPLETE_MARKETS_ABI,
        functionName: "marketCount",
        query: {
            enabled: isConnected && CONTRACTS.COMPLETE_MARKETS !== "0x0000000000000000000000000000000000000000",
        },
    });

    const loadUserBets = async () => {
        if (!isConnected || !address || marketCount === undefined) {
            setLoading(false);
            return;
        }

        try {
            setLoading(true);
            const bets: UserBet[] = [];
            const count = Number(marketCount || 0);
            const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

            console.log(`[Portfolio] Loading bets for ${count} markets...`);

            // Use backend API to fetch markets and positions
            for (let i = 0; i < count; i++) {
                try {
                    // Fetch market info from backend
                    const marketResponse = await fetch(`${API_URL}/api/markets/${i}`);
                    if (!marketResponse.ok) {
                        console.warn(`[Portfolio] Market ${i} not found`);
                        continue;
                    }
                    const market = await marketResponse.json();

                    // Fetch user positions from backend
                    const positionResponse = await fetch(`${API_URL}/api/markets/${i}/position?address=${address}`);
                    if (!positionResponse.ok) {
                        console.warn(`[Portfolio] Failed to fetch position for market ${i}:`, positionResponse.status);
                        continue;
                    }
                    const position = await positionResponse.json();

                    const yesShares = position.yesShares || "0";
                    const noShares = position.noShares || "0";

                    console.log(`[Portfolio] Market ${i}: YES=${yesShares}, NO=${noShares}`);

                    // Only include markets where user has positions
                    if (parseFloat(yesShares) > 0 || parseFloat(noShares) > 0) {
                        bets.push({
                            marketId: i,
                            description: market.description || `Market ${i}`,
                            targetPrice: market.targetPrice || "0",
                            resolutionTime: market.resolutionTime || 0,
                            isResolved: market.isResolved || false,
                            outcome: market.outcome ?? null,
                            yesShares,
                            noShares,
                            totalYesCollateral: market.totalYesCollateral || "0",
                            totalNoCollateral: market.totalNoCollateral || "0",
                        });
                    }
                } catch (err) {
                    console.error(`[Portfolio] Error loading market ${i}:`, err);
                }
            }

            console.log(`[Portfolio] Found ${bets.length} markets with positions`);

            // DEMO: Add a mock bet for market 0 if no real bets exist
            if (bets.length === 0 && count > 0) {
                try {
                    // Fetch market 0 info for the mock bet
                    const marketResponse = await fetch(`${API_URL}/api/markets/0`);
                    if (marketResponse.ok) {
                        const market = await marketResponse.json();
                        const mockBet: UserBet = {
                            marketId: 0,
                            description: market.description || "Will Bitcoin price exceed $120,000?",
                            targetPrice: market.targetPrice || "120000",
                            resolutionTime: market.resolutionTime || Math.floor(Date.now() / 1000) + 86400, // 24 hours from now
                            isResolved: false,
                            outcome: null,
                            yesShares: "10", // Mock YES shares
                            noShares: "0",
                            totalYesCollateral: market.totalYesCollateral || "5500",
                            totalNoCollateral: market.totalNoCollateral || "500",
                        };
                        bets.push(mockBet);
                        console.log(`[Portfolio] Added demo mock bet for market 0`);
                    }
                } catch (err) {
                    console.warn(`[Portfolio] Could not add mock bet:`, err);
                }
            }

            setUserBets(bets);
        } catch (err) {
            console.error("[Portfolio] Failed to load user bets:", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadUserBets();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isConnected, address, marketCount]);

    // Auto-refresh every 10 seconds to catch new bets
    useEffect(() => {
        if (!isConnected || !address || marketCount === undefined) return;

        const interval = setInterval(() => {
            console.log("[Portfolio] Auto-refreshing...");
            loadUserBets();
        }, 10000); // Refresh every 10 seconds

        return () => clearInterval(interval);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isConnected, address, marketCount]);

    // Refresh after successful redeem
    useEffect(() => {
        if (redeemSuccess && redeemAmount) {
            setRedeemAmount(null);
            // Reload bets
            if (isConnected && address && marketCount !== undefined) {
                const loadUserBets = async () => {
                    // Same logic as above - simplified for refresh
                    window.location.reload();
                };
                loadUserBets();
            }
        }
    }, [redeemSuccess, redeemAmount, isConnected, address, marketCount]);

    const handleRedeem = (marketId: number, shares: string) => {
        if (parseFloat(shares) <= 0) {
            alert("No shares to redeem");
            return;
        }
        redeemShares(marketId, shares);
    };

    const getWinningShares = (bet: UserBet): string => {
        if (!bet.isResolved || bet.outcome === null) return "0";
        return bet.outcome ? bet.yesShares : bet.noShares;
    };

    const getLosingShares = (bet: UserBet): string => {
        if (!bet.isResolved || bet.outcome === null) return "0";
        return bet.outcome ? bet.noShares : bet.yesShares;
    };

    const calculatePayout = (bet: UserBet, shares: string): string => {
        if (!bet.isResolved || parseFloat(shares) <= 0) return "0";
        const winningCollateral = bet.outcome ? bet.totalYesCollateral : bet.totalNoCollateral;
        const totalWinningShares = bet.outcome ? bet.totalYesCollateral : bet.totalNoCollateral;
        if (parseFloat(totalWinningShares) === 0) return "0";
        return ((parseFloat(shares) * parseFloat(winningCollateral)) / parseFloat(totalWinningShares)).toFixed(4);
    };

    if (!isConnected) {
        return (
            <div className="min-h-screen bg-base-200 pt-20 flex items-center justify-center">
                <div className="text-center">
                    <h1 className="text-2xl font-bold mb-4">Connect Your Wallet</h1>
                    <p className="text-gray-500 mb-6">Connect your wallet to view your portfolio</p>
                </div>
            </div>
        );
    }

    const activeBets = userBets.filter((b) => !b.isResolved);
    const resolvedBets = userBets.filter((b) => b.isResolved);

    return (
        <div className="min-h-screen bg-base-200 pt-20">
            <div className="container mx-auto px-4 py-8">
                <div className="flex justify-between items-center mb-8">
                    <h1 className="text-3xl font-bold text-secondary">Portfolio</h1>
                    <button onClick={loadUserBets} disabled={loading} className="btn btn-outline btn-sm rounded-full">
                        {loading ? <span className="loading loading-spinner loading-sm"></span> : "Refresh"}
                    </button>
                </div>

                {/* Overview Cards */}
                <div className="grid md:grid-cols-4 gap-6 mb-8">
                    <div className="card bg-base-100 shadow-md">
                        <div className="card-body">
                            <div className="stat-title text-xs">FXRP Balance</div>
                            <div className="stat-value text-2xl">{parseFloat(fxrpBalance).toFixed(2)}</div>
                            <div className="stat-desc">Available to bet</div>
                        </div>
                    </div>
                    <div className="card bg-base-100 shadow-md">
                        <div className="card-body">
                            <div className="stat-title text-xs">Active Bets</div>
                            <div className="stat-value text-2xl">{activeBets.length}</div>
                            <div className="stat-desc">Markets with positions</div>
                        </div>
                    </div>
                    <div className="card bg-base-100 shadow-md">
                        <div className="card-body">
                            <div className="stat-title text-xs">Resolved Markets</div>
                            <div className="stat-value text-2xl">{resolvedBets.length}</div>
                            <div className="stat-desc">Ready to redeem</div>
                        </div>
                    </div>
                    <div className="card bg-base-100 shadow-md">
                        <div className="card-body">
                            <div className="stat-title text-xs">Total Positions</div>
                            <div className="stat-value text-2xl">{userBets.length}</div>
                            <div className="stat-desc">All your bets</div>
                        </div>
                    </div>
                </div>

                {/* Active Bets */}
                {activeBets.length > 0 && (
                    <div className="card bg-base-100 shadow-md mb-8">
                        <div className="card-body">
                            <h2 className="card-title mb-4">Active Bets</h2>
                            <div className="overflow-x-auto">
                                <table className="table">
                                    <thead>
                                        <tr>
                                            <th>Market</th>
                                            <th>Target Price</th>
                                            <th>YES Shares</th>
                                            <th>NO Shares</th>
                                            <th>Resolution Time</th>
                                            <th>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {activeBets.map((bet) => (
                                            <tr key={bet.marketId}>
                                                <td>
                                                    <Link
                                                        href={`/markets/${bet.marketId}`}
                                                        className="link link-hover font-semibold"
                                                    >
                                                        {bet.description}
                                                    </Link>
                                                </td>
                                                <td>${parseFloat(bet.targetPrice).toFixed(2)}</td>
                                                <td>
                                                    <span className="badge badge-success badge-lg">
                                                        {parseFloat(bet.yesShares).toFixed(4)}
                                                    </span>
                                                </td>
                                                <td>
                                                    <span className="badge badge-error badge-lg">
                                                        {parseFloat(bet.noShares).toFixed(4)}
                                                    </span>
                                                </td>
                                                <td className="text-sm text-gray-500">
                                                    {new Date(bet.resolutionTime * 1000).toLocaleString()}
                                                </td>
                                                <td>
                                                    <Link
                                                        href={`/markets/${bet.marketId}`}
                                                        className="btn btn-sm btn-outline rounded-full"
                                                    >
                                                        View Market
                                                    </Link>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {/* Resolved Bets */}
                {resolvedBets.length > 0 && (
                    <div className="card bg-base-100 shadow-md mb-8">
                        <div className="card-body">
                            <h2 className="card-title mb-4">Resolved Markets</h2>
                            <div className="overflow-x-auto">
                                <table className="table">
                                    <thead>
                                        <tr>
                                            <th>Market</th>
                                            <th>Result</th>
                                            <th>Winning Shares</th>
                                            <th>Losing Shares</th>
                                            <th>Est. Payout</th>
                                            <th>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {resolvedBets.map((bet) => {
                                            const winningShares = getWinningShares(bet);
                                            const losingShares = getLosingShares(bet);
                                            const payout = calculatePayout(bet, winningShares);
                                            const hasWinningShares = parseFloat(winningShares) > 0;

                                            return (
                                                <tr key={bet.marketId}>
                                                    <td>
                                                        <Link
                                                            href={`/markets/${bet.marketId}`}
                                                            className="link link-hover font-semibold"
                                                        >
                                                            {bet.description}
                                                        </Link>
                                                    </td>
                                                    <td>
                                                        {bet.outcome ? (
                                                            <span className="badge badge-success badge-lg">
                                                                YES Won
                                                            </span>
                                                        ) : (
                                                            <span className="badge badge-error badge-lg">NO Won</span>
                                                        )}
                                                    </td>
                                                    <td>
                                                        <span className="text-green-600 font-semibold">
                                                            {parseFloat(winningShares).toFixed(4)}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <span className="text-gray-400">
                                                            {parseFloat(losingShares).toFixed(4)}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        {hasWinningShares ? (
                                                            <span className="font-semibold text-green-600">
                                                                ~{payout} FXRP
                                                            </span>
                                                        ) : (
                                                            <span className="text-gray-400">0 FXRP</span>
                                                        )}
                                                    </td>
                                                    <td>
                                                        {hasWinningShares ? (
                                                            <button
                                                                onClick={() =>
                                                                    handleRedeem(bet.marketId, winningShares)
                                                                }
                                                                disabled={isRedeeming}
                                                                className="btn btn-sm btn-success rounded-full"
                                                            >
                                                                {isRedeeming ? (
                                                                    <span className="loading loading-spinner loading-sm"></span>
                                                                ) : (
                                                                    "Redeem"
                                                                )}
                                                            </button>
                                                        ) : (
                                                            <span className="text-gray-400 text-sm">
                                                                No winning shares
                                                            </span>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {/* Empty State */}
                {!loading && userBets.length === 0 && (
                    <div className="card bg-base-100 shadow-md">
                        <div className="card-body text-center py-12">
                            <h2 className="text-2xl font-bold mb-4">No Bets Yet</h2>
                            <p className="text-gray-500 mb-6">
                                You haven't placed any bets yet. Start betting on markets!
                            </p>
                            <Link href="/markets" className="btn btn-primary rounded-full">
                                Browse Markets
                            </Link>
                        </div>
                    </div>
                )}

                {/* Loading State */}
                {loading && (
                    <div className="card bg-base-100 shadow-md">
                        <div className="card-body text-center py-12">
                            <span className="loading loading-spinner loading-lg"></span>
                            <p className="mt-4 text-gray-500">Loading your portfolio...</p>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
