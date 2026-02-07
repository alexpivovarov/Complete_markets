'use client';

import { useState, useEffect } from 'react';
import { useAccount } from 'wagmi';
import { useFxrpBalance, useRedeemShares, fetchMarkets } from '@/hooks/useCompleteMarkets';
import Link from 'next/link';


export default function PortfolioPage() {
    const { address, isConnected } = useAccount();
    const { balance: fxrpBalance } = useFxrpBalance(address);
    const { redeemShares, isPending: isRedeeming } = useRedeemShares();
    const [markets, setMarkets] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (isConnected) {
            const loadMarkets = async () => {
                try {
                    const data = await fetchMarkets();
                    setMarkets(data);
                } catch (err) {
                    console.error('Failed to load markets:', err);
                } finally {
                    setLoading(false);
                }
            };
            loadMarkets();
        } else {
            setLoading(false);
        }
    }, [isConnected]);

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

    return (
        <div className="min-h-screen bg-base-200 pt-20">
            <div className="container mx-auto px-4 py-8">
                <h1 className="text-3xl font-bold text-secondary mb-8">Portfolio</h1>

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
                            <div className="stat-title text-xs">Active Markets</div>
                            <div className="stat-value text-2xl">
                                {markets.filter((m) => !m.isResolved).length}
                            </div>
                            <div className="stat-desc">With positions</div>
                        </div>
                    </div>
                    <div className="card bg-base-100 shadow-md">
                        <div className="card-body">
                            <div className="stat-title text-xs">Resolved Markets</div>
                            <div className="stat-value text-2xl">
                                {markets.filter((m) => m.isResolved).length}
                            </div>
                            <div className="stat-desc">Ready to redeem</div>
                        </div>
                    </div>
                    <div className="card bg-base-100 shadow-md">
                        <div className="card-body">
                            <div className="stat-title text-xs">Total Markets</div>
                            <div className="stat-value text-2xl">{markets.length}</div>
                            <div className="stat-desc">All markets</div>
                        </div>
                    </div>
                </div>

                {/* Your Markets */}
                <div className="card bg-base-100 shadow-md mb-8">
                    <div className="card-body">
                        <h2 className="card-title mb-4">Your Markets</h2>

                        {loading ? (
                            <div className="text-center py-8">
                                <span className="loading loading-spinner"></span>
                                <p className="mt-4 text-gray-500">Loading markets...</p>
                            </div>
                        ) : markets.length > 0 ? (
                            <div className="overflow-x-auto">
                                <table className="table">
                                    <thead>
                                        <tr>
                                            <th>Market ID</th>
                                            <th>Description</th>
                                            <th>Status</th>
                                            <th>Target Price</th>
                                            <th>Resolution Time</th>
                                            <th>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {markets.map((market) => (
                                            <tr key={market.marketId}>
                                                <td className="font-mono text-sm">{market.marketId}</td>
                                                <td>
                                                    <Link
                                                        href={`/markets/${market.marketId}`}
                                                        className="link link-hover"
                                                    >
                                                        {market.description}
                                                    </Link>
                                                </td>
                                                <td>
                                                    {market.isResolved ? (
                                                        <span className="badge badge-success">
                                                            {market.outcome ? 'YES Won' : 'NO Won'}
                                                        </span>
                                                    ) : (
                                                        <span className="badge badge-outline">Active</span>
                                                    )}
                                                </td>
                                                <td>${parseFloat(market.targetPrice).toFixed(2)}</td>
                                                <td className="text-sm text-gray-500">
                                                    {new Date(market.resolutionTime * 1000).toLocaleString()}
                                                </td>
                                                <td>
                                                    <Link
                                                        href={`/markets/${market.marketId}`}
                                                        className="btn btn-sm btn-outline rounded-full"
                                                    >
                                                        View
                                                    </Link>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <div className="text-center py-8">
                                <p className="text-gray-500 mb-4">No markets found</p>
                                <Link href="/markets" className="btn btn-primary rounded-full">
                                    Browse Markets
                                </Link>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
