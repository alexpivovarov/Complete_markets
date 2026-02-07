'use client';

import { useAccount } from 'wagmi';
import { useUserPosition, useFxrpBalance, useClaim } from '@/hooks/usePredictionMarket';
import Link from 'next/link';

// Demo positions - in production would come from contract events/indexer
const DEMO_POSITIONS = [
    {
        marketId: 'btc-100k',
        question: 'Will BTC reach $100,000?',
        symbol: 'BTC',
        outcome: 'YES',
        shares: '100',
        avgPrice: '0.55',
        currentPrice: '0.65',
        pnl: '+18.18%',
        pnlPositive: true,
    },
    {
        marketId: 'xrp-2',
        question: 'Will XRP reach $2.00?',
        symbol: 'XRP',
        outcome: 'NO',
        shares: '50',
        avgPrice: '0.35',
        currentPrice: '0.28',
        pnl: '+25.00%',
        pnlPositive: true,
    },
];

const DEMO_HISTORY = [
    {
        type: 'BUY',
        market: 'BTC $100K',
        outcome: 'YES',
        amount: '100',
        price: '0.55',
        date: '2025-01-15',
    },
    {
        type: 'SELL',
        market: 'ETH $5K',
        outcome: 'NO',
        amount: '25',
        price: '0.60',
        date: '2025-01-14',
    },
];

export default function PortfolioPage() {
    const { address, isConnected } = useAccount();
    const { yesBalance, noBalance } = useUserPosition(address);
    const { balance: fxrpBalance } = useFxrpBalance(address);
    const { claim, isPending: isClaiming } = useClaim();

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
                            <div className="stat-title text-xs">Active Positions</div>
                            <div className="stat-value text-2xl">{DEMO_POSITIONS.length}</div>
                            <div className="stat-desc">Across markets</div>
                        </div>
                    </div>
                    <div className="card bg-base-100 shadow-md">
                        <div className="card-body">
                            <div className="stat-title text-xs">Total Value</div>
                            <div className="stat-value text-2xl">$247.50</div>
                            <div className="stat-desc text-success">+12.5%</div>
                        </div>
                    </div>
                    <div className="card bg-base-100 shadow-md">
                        <div className="card-body">
                            <div className="stat-title text-xs">Claimable</div>
                            <div className="stat-value text-2xl text-success">$0</div>
                            <div className="stat-desc">From resolved markets</div>
                        </div>
                    </div>
                </div>

                {/* Active Positions */}
                <div className="card bg-base-100 shadow-md mb-8">
                    <div className="card-body">
                        <h2 className="card-title mb-4">Active Positions</h2>

                        {DEMO_POSITIONS.length > 0 ? (
                            <div className="overflow-x-auto">
                                <table className="table">
                                    <thead>
                                        <tr>
                                            <th>Market</th>
                                            <th>Position</th>
                                            <th>Shares</th>
                                            <th>Avg Price</th>
                                            <th>Current</th>
                                            <th>P&L</th>
                                            <th>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {DEMO_POSITIONS.map((position, i) => (
                                            <tr key={i}>
                                                <td>
                                                    <Link href={`/markets/${position.marketId}`} className="link link-hover">
                                                        <div className="font-medium">{position.question}</div>
                                                        <div className="text-sm text-gray-500">{position.symbol}/USD</div>
                                                    </Link>
                                                </td>
                                                <td>
                                                    <span className={`badge ${position.outcome === 'YES' ? 'badge-success' : 'badge-error'}`}>
                                                        {position.outcome}
                                                    </span>
                                                </td>
                                                <td>{position.shares}</td>
                                                <td>${position.avgPrice}</td>
                                                <td>${position.currentPrice}</td>
                                                <td className={position.pnlPositive ? 'text-success' : 'text-error'}>
                                                    {position.pnl}
                                                </td>
                                                <td>
                                                    <Link href={`/markets/${position.marketId}`} className="btn btn-sm btn-outline">
                                                        Trade
                                                    </Link>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <div className="text-center py-8">
                                <p className="text-gray-500 mb-4">No active positions</p>
                                <Link href="/markets" className="btn btn-primary">
                                    Browse Markets
                                </Link>
                            </div>
                        )}
                    </div>
                </div>

                {/* Transaction History */}
                <div className="card bg-base-100 shadow-md">
                    <div className="card-body">
                        <h2 className="card-title mb-4">Recent Activity</h2>

                        {DEMO_HISTORY.length > 0 ? (
                            <div className="overflow-x-auto">
                                <table className="table">
                                    <thead>
                                        <tr>
                                            <th>Type</th>
                                            <th>Market</th>
                                            <th>Outcome</th>
                                            <th>Amount</th>
                                            <th>Price</th>
                                            <th>Date</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {DEMO_HISTORY.map((tx, i) => (
                                            <tr key={i}>
                                                <td>
                                                    <span className={`badge ${tx.type === 'BUY' ? 'badge-success' : 'badge-warning'} badge-sm`}>
                                                        {tx.type}
                                                    </span>
                                                </td>
                                                <td>{tx.market}</td>
                                                <td>{tx.outcome}</td>
                                                <td>{tx.amount} FXRP</td>
                                                <td>${tx.price}</td>
                                                <td className="text-gray-500">{tx.date}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <div className="text-center py-8">
                                <p className="text-gray-500">No transaction history</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
