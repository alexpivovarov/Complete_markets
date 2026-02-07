'use client';

import { useState } from 'react';
import { useAccount } from 'wagmi';
import { useUserPosition, useFxrpBalance, useBuy, useApprove } from '@/hooks/usePredictionMarket';
import { useParams } from 'next/navigation';
import Link from 'next/link';

// Demo market data - in production would come from contract
const MARKET_DATA = {
    'btc-100k': {
        symbol: 'BTC',
        question: 'Will BTC reach $100,000?',
        description: 'This market resolves YES if the BTC/USD price reported by Flare FTSO is at or above $100,000 at expiration.',
        targetPrice: '100,000',
        expiration: new Date('2025-03-01'),
        yesPrice: 0.65,
        noPrice: 0.35,
        volume: '50,000',
        liquidity: '25,000',
    },
    'eth-5k': {
        symbol: 'ETH',
        question: 'Will ETH reach $5,000?',
        description: 'This market resolves YES if the ETH/USD price reported by Flare FTSO is at or above $5,000 at expiration.',
        targetPrice: '5,000',
        expiration: new Date('2025-02-15'),
        yesPrice: 0.45,
        noPrice: 0.55,
        volume: '25,000',
        liquidity: '12,500',
    },
    'xrp-2': {
        symbol: 'XRP',
        question: 'Will XRP reach $2.00?',
        description: 'This market resolves YES if the XRP/USD price reported by Flare FTSO is at or above $2.00 at expiration.',
        targetPrice: '2.00',
        expiration: new Date('2025-02-28'),
        yesPrice: 0.72,
        noPrice: 0.28,
        volume: '15,000',
        liquidity: '7,500',
    },
};

export default function MarketDetailPage() {
    const params = useParams();
    const id = params.id as string;
    const market = MARKET_DATA[id as keyof typeof MARKET_DATA];

    const { address, isConnected } = useAccount();
    const { yesBalance, noBalance } = useUserPosition(address);
    const { balance: fxrpBalance } = useFxrpBalance(address);
    const { buy, isPending: isBuying, isConfirming } = useBuy();
    const { approve, isPending: isApproving } = useApprove();

    const [selectedOutcome, setSelectedOutcome] = useState<'yes' | 'no'>('yes');
    const [amount, setAmount] = useState('');

    if (!market) {
        return (
            <div className="min-h-screen bg-base-200 pt-20 flex items-center justify-center">
                <div className="text-center">
                    <h1 className="text-2xl font-bold mb-4">Market Not Found</h1>
                    <Link href="/markets" className="btn btn-primary">Back to Markets</Link>
                </div>
            </div>
        );
    }

    const timeLeft = market.expiration.getTime() - Date.now();
    const daysLeft = Math.max(0, Math.floor(timeLeft / (1000 * 60 * 60 * 24)));
    const hoursLeft = Math.max(0, Math.floor((timeLeft % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)));

    const handleBuy = async () => {
        if (!amount || parseFloat(amount) <= 0) return;
        buy(selectedOutcome === 'yes', amount);
    };

    const handleApprove = () => {
        approve('1000000'); // Approve large amount
    };

    return (
        <div className="min-h-screen bg-base-200 pt-20">
            <div className="container mx-auto px-4 py-8">
                <div className="grid lg:grid-cols-3 gap-8">
                    {/* Main Content */}
                    <div className="lg:col-span-2 space-y-6">
                        {/* Market Header */}
                        <div className="card bg-base-100 shadow-md">
                            <div className="card-body">
                                <div className="flex items-center gap-3 mb-4">
                                    <span className="badge badge-primary badge-lg">{market.symbol}/USD</span>
                                    <span className="badge badge-outline">{daysLeft}d {hoursLeft}h left</span>
                                </div>

                                <h1 className="text-2xl font-bold mb-2">{market.question}</h1>
                                <p className="text-gray-500">{market.description}</p>

                                {/* Price Display */}
                                <div className="flex gap-8 mt-6">
                                    <div className="text-center">
                                        <div className="text-4xl font-bold text-success">{(market.yesPrice * 100).toFixed(0)}%</div>
                                        <div className="text-sm text-gray-500">YES Price</div>
                                    </div>
                                    <div className="text-center">
                                        <div className="text-4xl font-bold text-error">{(market.noPrice * 100).toFixed(0)}%</div>
                                        <div className="text-sm text-gray-500">NO Price</div>
                                    </div>
                                </div>

                                {/* Progress Bar */}
                                <div className="mt-6">
                                    <div className="flex justify-between text-sm mb-2">
                                        <span className="text-success font-medium">YES</span>
                                        <span className="text-error font-medium">NO</span>
                                    </div>
                                    <div className="w-full bg-error rounded-full h-4">
                                        <div
                                            className="bg-success h-4 rounded-l-full"
                                            style={{ width: `${market.yesPrice * 100}%` }}
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Market Stats */}
                        <div className="card bg-base-100 shadow-md">
                            <div className="card-body">
                                <h3 className="font-bold mb-4">Market Stats</h3>
                                <div className="grid grid-cols-3 gap-4">
                                    <div className="stat bg-base-200 rounded-lg p-4">
                                        <div className="stat-title text-xs">Volume</div>
                                        <div className="stat-value text-lg">${market.volume}</div>
                                    </div>
                                    <div className="stat bg-base-200 rounded-lg p-4">
                                        <div className="stat-title text-xs">Liquidity</div>
                                        <div className="stat-value text-lg">${market.liquidity}</div>
                                    </div>
                                    <div className="stat bg-base-200 rounded-lg p-4">
                                        <div className="stat-title text-xs">Target</div>
                                        <div className="stat-value text-lg">${market.targetPrice}</div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Resolution Info */}
                        <div className="card bg-base-100 shadow-md">
                            <div className="card-body">
                                <h3 className="font-bold mb-4">Resolution</h3>
                                <div className="flex items-center gap-4">
                                    <div className="badge badge-lg">FTSO Oracle</div>
                                    <span className="text-gray-500">
                                        Resolved automatically via Flare Time Series Oracle
                                    </span>
                                </div>
                                <p className="text-sm text-gray-400 mt-4">
                                    Expires: {market.expiration.toLocaleDateString()} at {market.expiration.toLocaleTimeString()}
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Trading Panel */}
                    <div className="space-y-6">
                        <div className="card bg-base-100 shadow-md sticky top-24">
                            <div className="card-body">
                                <h3 className="font-bold mb-4">Place Bet</h3>

                                {!isConnected ? (
                                    <div className="text-center py-8">
                                        <p className="text-gray-500 mb-4">Connect wallet to trade</p>
                                    </div>
                                ) : (
                                    <>
                                        {/* Outcome Selection */}
                                        <div className="grid grid-cols-2 gap-3 mb-4">
                                            <button
                                                onClick={() => setSelectedOutcome('yes')}
                                                className={`btn btn-lg ${selectedOutcome === 'yes' ? 'btn-success' : 'btn-outline'}`}
                                            >
                                                YES
                                            </button>
                                            <button
                                                onClick={() => setSelectedOutcome('no')}
                                                className={`btn btn-lg ${selectedOutcome === 'no' ? 'btn-error' : 'btn-outline'}`}
                                            >
                                                NO
                                            </button>
                                        </div>

                                        {/* Amount Input */}
                                        <div className="form-control mb-4">
                                            <label className="label">
                                                <span className="label-text">Amount (FXRP)</span>
                                                <span className="label-text-alt">Balance: {parseFloat(fxrpBalance).toFixed(2)}</span>
                                            </label>
                                            <input
                                                type="number"
                                                placeholder="0.00"
                                                className="input input-bordered w-full"
                                                value={amount}
                                                onChange={(e) => setAmount(e.target.value)}
                                            />
                                        </div>

                                        {/* Potential Payout */}
                                        {amount && parseFloat(amount) > 0 && (
                                            <div className="bg-base-200 rounded-lg p-4 mb-4">
                                                <div className="flex justify-between text-sm">
                                                    <span>Potential Payout</span>
                                                    <span className="font-bold">
                                                        {(parseFloat(amount) / (selectedOutcome === 'yes' ? market.yesPrice : market.noPrice)).toFixed(2)} FXRP
                                                    </span>
                                                </div>
                                                <div className="flex justify-between text-sm mt-2">
                                                    <span>Potential Profit</span>
                                                    <span className="text-success font-bold">
                                                        +{((parseFloat(amount) / (selectedOutcome === 'yes' ? market.yesPrice : market.noPrice)) - parseFloat(amount)).toFixed(2)} FXRP
                                                    </span>
                                                </div>
                                            </div>
                                        )}

                                        {/* Action Buttons */}
                                        <button
                                            onClick={handleApprove}
                                            className="btn btn-outline btn-block mb-2"
                                            disabled={isApproving}
                                        >
                                            {isApproving ? 'Approving...' : 'Approve FXRP'}
                                        </button>

                                        <button
                                            onClick={handleBuy}
                                            className={`btn btn-block ${selectedOutcome === 'yes' ? 'btn-success' : 'btn-error'}`}
                                            disabled={isBuying || isConfirming || !amount}
                                        >
                                            {isBuying || isConfirming ? 'Processing...' : `Buy ${selectedOutcome.toUpperCase()}`}
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>

                        {/* Your Position */}
                        {isConnected && (
                            <div className="card bg-base-100 shadow-md">
                                <div className="card-body">
                                    <h3 className="font-bold mb-4">Your Position</h3>
                                    <div className="space-y-3">
                                        <div className="flex justify-between">
                                            <span className="text-success">YES Shares</span>
                                            <span className="font-bold">{parseFloat(yesBalance).toFixed(2)}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-error">NO Shares</span>
                                            <span className="font-bold">{parseFloat(noBalance).toFixed(2)}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
