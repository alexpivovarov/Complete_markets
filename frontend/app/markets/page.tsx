"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { fetchMarkets } from "@/hooks/useCompleteMarkets";

interface Market {
    marketId: number;
    description: string;
    feedId: string;
    targetPrice: string;
    resolutionTime: number;
    isResolved: boolean;
    outcome: boolean;
    totalYesCollateral: string;
    totalNoCollateral: string;
    creator: string;
}

function MarketCard({ market }: { market: Market }) {
    const timeLeft = market.resolutionTime * 1000 - Date.now();
    const daysLeft = Math.max(0, Math.floor(timeLeft / (1000 * 60 * 60 * 24)));
    const hoursLeft = Math.max(0, Math.floor((timeLeft % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)));

    const totalCollateral = parseFloat(market.totalYesCollateral) + parseFloat(market.totalNoCollateral);
    const yesCollateral = parseFloat(market.totalYesCollateral);
    const noCollateral = parseFloat(market.totalNoCollateral);
    const yesPrice = totalCollateral > 0 ? yesCollateral / totalCollateral : 0.5;

    // Extract asset symbol from feedId or description
    const getAssetSymbol = () => {
        if (market.feedId.includes("XRP")) return "XRP";
        if (market.feedId.includes("BTC")) return "BTC";
        if (market.feedId.includes("ETH")) return "ETH";
        return "ASSET";
    };

    return (
        <Link href={`/markets/${market.marketId}`}>
            <div className="card bg-base-100 shadow-md hover:shadow-lg transition-all duration-300 border border-base-300/50 hover:border-primary/30 cursor-pointer">
                <div className="card-body">
                    <div className="flex justify-between items-start mb-2">
                        <span className="badge badge-outline badge-lg">{getAssetSymbol()}/USD</span>
                        {market.isResolved ? (
                            <span className="badge badge-success">Resolved</span>
                        ) : (
                            <span className="text-sm text-gray-500">
                                {daysLeft}d {hoursLeft}h left
                            </span>
                        )}
                    </div>

                    <h3 className="card-title text-lg mb-4">{market.description}</h3>

                    <div className="flex justify-between items-center mb-4">
                        <div className="flex gap-4">
                            <div className="text-center">
                                <div className="text-2xl font-bold text-success">{(yesPrice * 100).toFixed(0)}%</div>
                                <div className="text-xs text-gray-500">YES</div>
                            </div>
                            <div className="text-center">
                                <div className="text-2xl font-bold text-error">
                                    {((1 - yesPrice) * 100).toFixed(0)}%
                                </div>
                                <div className="text-xs text-gray-500">NO</div>
                            </div>
                        </div>
                    </div>

                    <div className="w-full bg-base-200 rounded-full h-2 mb-4">
                        <div className="bg-success h-2 rounded-full" style={{ width: `${yesPrice * 100}%` }} />
                    </div>

                    <div className="flex justify-between text-sm text-gray-500">
                        <span>Target: ${parseFloat(market.targetPrice).toFixed(2)}</span>
                        <span>Vol: ${totalCollateral.toFixed(0)}</span>
                    </div>
                </div>
            </div>
        </Link>
    );
}

export default function MarketsPage() {
    const [markets, setMarkets] = useState<Market[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const loadMarkets = async () => {
            try {
                setLoading(true);
                const data = await fetchMarkets();
                setMarkets(data);
            } catch (err) {
                setError(err instanceof Error ? err.message : "Failed to load markets");
            } finally {
                setLoading(false);
            }
        };

        loadMarkets();
    }, []);

    return (
        <div className="min-h-screen bg-base-200 pt-20">
            <div className="container mx-auto px-4 py-8">
                <div className="flex justify-between items-center mb-8">
                    <div>
                        <h1 className="text-3xl font-bold text-secondary">Markets</h1>
                        <p className="text-gray-500 mt-1">Bet on crypto price movements</p>
                    </div>
                    <Link href="/markets/create" className="btn btn-primary rounded-full">
                        Create Market
                    </Link>
                </div>

                {/* Filters */}
                <div className="flex gap-4 mb-8">
                    <select className="select select-bordered rounded-full">
                        <option>All Assets</option>
                        <option>BTC</option>
                        <option>ETH</option>
                        <option>XRP</option>
                    </select>
                    <select className="select select-bordered rounded-full">
                        <option>All Status</option>
                        <option>Active</option>
                        <option>Resolved</option>
                    </select>
                    <input
                        type="text"
                        placeholder="Search markets..."
                        className="input input-bordered rounded-full flex-1 max-w-xs"
                    />
                </div>

                {/* Loading State */}
                {loading && (
                    <div className="text-center py-16">
                        <span className="loading loading-spinner loading-lg"></span>
                        <p className="mt-4 text-gray-500">Loading markets...</p>
                    </div>
                )}

                {/* Error State */}
                {error && (
                    <div className="alert alert-error mb-8">
                        <span>❌ {error}</span>
                    </div>
                )}

                {/* Markets Grid */}
                {!loading && !error && (
                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {markets.map((market) => (
                            <MarketCard key={market.marketId} market={market} />
                        ))}
                    </div>
                )}

                {/* Empty State */}
                {!loading && !error && markets.length === 0 && (
                    <div className="text-center py-16">
                        <div className="text-6xl mb-4">📊</div>
                        <h3 className="text-xl font-semibold mb-2">No Markets Yet</h3>
                        <p className="text-gray-500 mb-6">Be the first to create a prediction market!</p>
                        <Link href="/markets/create" className="btn btn-primary rounded-full">
                            Create Market
                        </Link>
                    </div>
                )}
            </div>
        </div>
    );
}
