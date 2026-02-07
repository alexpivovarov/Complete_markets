'use client';

import Link from 'next/link';

// Mock markets for demo - in production, this would come from a factory contract or indexer
const DEMO_MARKETS = [
    {
        id: 'btc-100k',
        symbol: 'BTC',
        question: 'Will BTC reach $100,000?',
        targetPrice: '100000',
        expiration: new Date('2025-03-01'),
        volume: '50,000',
        yesPrice: 0.65,
    },
    {
        id: 'eth-5k',
        symbol: 'ETH',
        question: 'Will ETH reach $5,000?',
        targetPrice: '5000',
        expiration: new Date('2025-02-15'),
        volume: '25,000',
        yesPrice: 0.45,
    },
    {
        id: 'xrp-2',
        symbol: 'XRP',
        question: 'Will XRP reach $2.00?',
        targetPrice: '2',
        expiration: new Date('2025-02-28'),
        volume: '15,000',
        yesPrice: 0.72,
    },
];

function MarketCard({ market }: { market: typeof DEMO_MARKETS[0] }) {
    const timeLeft = market.expiration.getTime() - Date.now();
    const daysLeft = Math.max(0, Math.floor(timeLeft / (1000 * 60 * 60 * 24)));

    return (
        <Link href={`/markets/${market.id}`}>
            <div className="card bg-base-100 shadow-md hover:shadow-lg transition-all duration-300 border border-base-300/50 hover:border-primary/30 cursor-pointer">
                <div className="card-body">
                    <div className="flex justify-between items-start mb-2">
                        <span className="badge badge-outline badge-lg">{market.symbol}/USD</span>
                        <span className="text-sm text-gray-500">{daysLeft}d left</span>
                    </div>

                    <h3 className="card-title text-lg mb-4">{market.question}</h3>

                    <div className="flex justify-between items-center mb-4">
                        <div className="flex gap-4">
                            <div className="text-center">
                                <div className="text-2xl font-bold text-success">{(market.yesPrice * 100).toFixed(0)}%</div>
                                <div className="text-xs text-gray-500">YES</div>
                            </div>
                            <div className="text-center">
                                <div className="text-2xl font-bold text-error">{((1 - market.yesPrice) * 100).toFixed(0)}%</div>
                                <div className="text-xs text-gray-500">NO</div>
                            </div>
                        </div>
                    </div>

                    <div className="w-full bg-base-200 rounded-full h-2 mb-4">
                        <div
                            className="bg-success h-2 rounded-full"
                            style={{ width: `${market.yesPrice * 100}%` }}
                        />
                    </div>

                    <div className="flex justify-between text-sm text-gray-500">
                        <span>Target: ${market.targetPrice}</span>
                        <span>Vol: ${market.volume}</span>
                    </div>
                </div>
            </div>
        </Link>
    );
}

export default function MarketsPage() {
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

                {/* Markets Grid */}
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {DEMO_MARKETS.map((market) => (
                        <MarketCard key={market.id} market={market} />
                    ))}
                </div>

                {/* Empty State */}
                {DEMO_MARKETS.length === 0 && (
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
