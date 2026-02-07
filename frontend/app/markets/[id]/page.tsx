'use client';

import { useState, useEffect } from 'react';
import { useAccount } from 'wagmi';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
    useMarketInfo,
    useUserPosition,
    useFxrpBalance,
    usePlaceBet,
    useApprove,
    fetchMarket,
    placeBetViaAPI,
    resolveMarket,
} from '@/hooks/useCompleteMarkets';
import { API_BASE_URL } from '@/lib/contracts';

export default function MarketDetailPage() {
    const params = useParams();
    const router = useRouter();
    const marketId = parseInt(params.id as string);

    const { address, isConnected } = useAccount();
    const { market, tokens, refetch: refetchMarket } = useMarketInfo(isNaN(marketId) ? undefined : marketId);
    const { yesShares, noShares, refetch: refetchPosition } = useUserPosition(
        isNaN(marketId) ? undefined : marketId,
        address
    );
    const { balance: fxrpBalance, refetch: refetchBalance } = useFxrpBalance(address);
    const { placeBet, isPending: isPlacingBet, isConfirming, isSuccess, hash } = usePlaceBet();
    const { approve, isPending: isApproving, isSuccess: isApproved } = useApprove();

    const [selectedOutcome, setSelectedOutcome] = useState<'yes' | 'no'>('yes');
    const [amount, setAmount] = useState('');
    const [bettingMethod, setBettingMethod] = useState<'direct' | 'smart-account'>('direct');
    const [xrplAddress, setXrplAddress] = useState('');
    const [smartAccountStatus, setSmartAccountStatus] = useState<{
        operationId: string | null;
        status: string;
        memo: string | null;
    }>({
        operationId: null,
        status: 'idle',
        memo: null,
    });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (isNaN(marketId)) {
            setError('Invalid market ID');
            setLoading(false);
            return;
        }

        const loadMarket = async () => {
            try {
                setLoading(true);
                await fetchMarket(marketId);
                refetchMarket();
            } catch (err) {
                setError(err instanceof Error ? err.message : 'Failed to load market');
            } finally {
                setLoading(false);
            }
        };

        loadMarket();
    }, [marketId, refetchMarket]);

    useEffect(() => {
        if (isSuccess) {
            refetchPosition();
            refetchBalance();
            refetchMarket();
        }
    }, [isSuccess, refetchPosition, refetchBalance, refetchMarket]);

    const handleApprove = () => {
        if (!amount) return;
        approve((parseFloat(amount) * 1.1).toString()); // Approve 10% more for safety
    };

    const handlePlaceBet = async () => {
        if (!amount || parseFloat(amount) <= 0 || !address) return;

        if (bettingMethod === 'direct') {
            // Direct contract call
            placeBet(marketId, selectedOutcome === 'yes', amount);
        } else {
            // Smart account betting
            await handleSmartAccountBet();
        }
    };

    const handleSmartAccountBet = async () => {
        if (!xrplAddress || !amount) {
            alert('Please enter your XRPL address');
            return;
        }

        try {
            setSmartAccountStatus(prev => ({ ...prev, status: 'registering' }));

            // Register betting instruction
            const registerResponse = await fetch(`${API_BASE_URL}/api/smart-accounts/register-betting`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    marketId,
                    isYes: selectedOutcome === 'yes',
                    collateralAmount: amount,
                }),
            });

            if (!registerResponse.ok) {
                const error = await registerResponse.json();
                throw new Error(error.error || 'Failed to register betting instruction');
            }

            const registerData = await registerResponse.json();
            setSmartAccountStatus({
                operationId: registerData.operationId,
                status: 'registered',
                memo: registerData.memo,
            });

            // Send XRPL payment
            const paymentResponse = await fetch(`${API_BASE_URL}/api/smart-accounts/send-betting-payment`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    operationId: registerData.operationId,
                    xrplAddress,
                }),
            });

            if (!paymentResponse.ok) {
                const error = await paymentResponse.json();
                throw new Error(error.error || 'Failed to send payment');
            }

            const paymentData = await paymentResponse.json();
            setSmartAccountStatus(prev => ({
                ...prev,
                status: 'payment_sent',
            }));

            alert('XRPL payment sent! Betting will be processed via smart account.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Smart account betting failed');
            setSmartAccountStatus(prev => ({ ...prev, status: 'failed' }));
        }
    };

    const handleResolve = async () => {
        if (!confirm('Are you sure you want to resolve this market?')) return;

        try {
            await resolveMarket(marketId);
            alert('Market resolved successfully!');
            refetchMarket();
        } catch (err) {
            alert(err instanceof Error ? err.message : 'Failed to resolve market');
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-base-200 pt-20 flex items-center justify-center">
                <span className="loading loading-spinner loading-lg"></span>
            </div>
        );
    }

    if (error || !market) {
        return (
            <div className="min-h-screen bg-base-200 pt-20 flex items-center justify-center">
                <div className="text-center">
                    <h1 className="text-2xl font-bold mb-4">Market Not Found</h1>
                    <p className="text-gray-500 mb-4">{error || 'Market does not exist'}</p>
                    <Link href="/markets" className="btn btn-primary rounded-full">
                        Back to Markets
                    </Link>
                </div>
            </div>
        );
    }

    const timeLeft = market.resolutionTime * 1000 - Date.now();
    const daysLeft = Math.max(0, Math.floor(timeLeft / (1000 * 60 * 60 * 24)));
    const hoursLeft = Math.max(0, Math.floor((timeLeft % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)));

    const totalCollateral = parseFloat(market.totalYesCollateral) + parseFloat(market.totalNoCollateral);
    const yesCollateral = parseFloat(market.totalYesCollateral);
    const noCollateral = parseFloat(market.totalNoCollateral);
    const yesPrice = totalCollateral > 0 ? yesCollateral / totalCollateral : 0.5;
    const noPrice = 1 - yesPrice;

    // Extract asset symbol from feedId
    const getAssetSymbol = () => {
        if (market.feedId.includes('XRP')) return 'XRP';
        if (market.feedId.includes('BTC')) return 'BTC';
        if (market.feedId.includes('ETH')) return 'ETH';
        return 'ASSET';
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
                                    <span className="badge badge-primary badge-lg">{getAssetSymbol()}/USD</span>
                                    {market.isResolved ? (
                                        <span className="badge badge-success">
                                            {market.outcome ? 'YES Won' : 'NO Won'}
                                        </span>
                                    ) : (
                                        <span className="badge badge-outline">
                                            {daysLeft}d {hoursLeft}h left
                                        </span>
                                    )}
                                </div>

                                <h1 className="text-2xl font-bold mb-2">{market.description}</h1>
                                <p className="text-gray-500">
                                    This market resolves YES if the price is at or above ${parseFloat(market.targetPrice).toFixed(2)} at expiration.
                                </p>

                                {/* Price Display */}
                                <div className="flex gap-8 mt-6">
                                    <div className="text-center">
                                        <div className="text-4xl font-bold text-success">{(yesPrice * 100).toFixed(0)}%</div>
                                        <div className="text-sm text-gray-500">YES Price</div>
                                    </div>
                                    <div className="text-center">
                                        <div className="text-4xl font-bold text-error">{(noPrice * 100).toFixed(0)}%</div>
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
                                            style={{ width: `${yesPrice * 100}%` }}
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
                                        <div className="stat-title text-xs">Total Volume</div>
                                        <div className="stat-value text-lg">${totalCollateral.toFixed(0)}</div>
                                    </div>
                                    <div className="stat bg-base-200 rounded-lg p-4">
                                        <div className="stat-title text-xs">YES Collateral</div>
                                        <div className="stat-value text-lg text-success">${yesCollateral.toFixed(0)}</div>
                                    </div>
                                    <div className="stat bg-base-200 rounded-lg p-4">
                                        <div className="stat-title text-xs">NO Collateral</div>
                                        <div className="stat-value text-lg text-error">${noCollateral.toFixed(0)}</div>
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
                                    Expires: {new Date(market.resolutionTime * 1000).toLocaleString()}
                                </p>
                                {!market.isResolved && Date.now() >= market.resolutionTime * 1000 && (
                                    <button
                                        onClick={handleResolve}
                                        className="btn btn-primary btn-sm mt-4 rounded-full"
                                    >
                                        Resolve Market
                                    </button>
                                )}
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
                                        {/* Betting Method Selection */}
                                        <div className="tabs tabs-boxed mb-4">
                                            <button
                                                className={`tab ${bettingMethod === 'direct' ? 'tab-active' : ''}`}
                                                onClick={() => setBettingMethod('direct')}
                                            >
                                                Direct
                                            </button>
                                            <button
                                                className={`tab ${bettingMethod === 'smart-account' ? 'tab-active' : ''}`}
                                                onClick={() => setBettingMethod('smart-account')}
                                            >
                                                Smart Account
                                            </button>
                                        </div>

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
                                                <span className="label-text-alt">
                                                    Balance: {parseFloat(fxrpBalance).toFixed(2)}
                                                </span>
                                            </label>
                                            <input
                                                type="number"
                                                placeholder="0.00"
                                                className="input input-bordered w-full"
                                                value={amount}
                                                onChange={(e) => setAmount(e.target.value)}
                                            />
                                        </div>

                                        {/* Smart Account XRPL Address */}
                                        {bettingMethod === 'smart-account' && (
                                            <div className="form-control mb-4">
                                                <label className="label">
                                                    <span className="label-text">XRPL Address</span>
                                                </label>
                                                <input
                                                    type="text"
                                                    placeholder="r..."
                                                    className="input input-bordered w-full"
                                                    value={xrplAddress}
                                                    onChange={(e) => setXrplAddress(e.target.value)}
                                                />
                                                <label className="label">
                                                    <span className="label-text-alt">
                                                        Your XRPL address for smart account payment
                                                    </span>
                                                </label>
                                            </div>
                                        )}

                                        {/* Potential Payout */}
                                        {amount && parseFloat(amount) > 0 && (
                                            <div className="bg-base-200 rounded-lg p-4 mb-4">
                                                <div className="flex justify-between text-sm">
                                                    <span>Shares You'll Get</span>
                                                    <span className="font-bold">
                                                        {parseFloat(amount).toFixed(2)} {selectedOutcome.toUpperCase()}
                                                    </span>
                                                </div>
                                            </div>
                                        )}

                                        {/* Action Buttons */}
                                        {bettingMethod === 'direct' && (
                                            <>
                                                <button
                                                    onClick={handleApprove}
                                                    className="btn btn-outline btn-block mb-2 rounded-full"
                                                    disabled={isApproving || isApproved}
                                                >
                                                    {isApproving ? 'Approving...' : isApproved ? 'Approved ✓' : 'Approve FXRP'}
                                                </button>

                                                <button
                                                    onClick={handlePlaceBet}
                                                    className={`btn btn-block rounded-full ${selectedOutcome === 'yes' ? 'btn-success' : 'btn-error'}`}
                                                    disabled={isPlacingBet || isConfirming || !amount || !isApproved}
                                                >
                                                    {isPlacingBet || isConfirming ? 'Processing...' : `Bet ${selectedOutcome.toUpperCase()}`}
                                                </button>
                                            </>
                                        )}

                                        {bettingMethod === 'smart-account' && (
                                            <button
                                                onClick={handlePlaceBet}
                                                className={`btn btn-block rounded-full ${selectedOutcome === 'yes' ? 'btn-success' : 'btn-error'}`}
                                                disabled={smartAccountStatus.status === 'registering' || smartAccountStatus.status === 'payment_sent' || !amount || !xrplAddress}
                                            >
                                                {smartAccountStatus.status === 'registering' ? 'Registering...' : smartAccountStatus.status === 'payment_sent' ? 'Payment Sent ✓' : `Bet via Smart Account`}
                                            </button>
                                        )}

                                        {/* Smart Account Status */}
                                        {bettingMethod === 'smart-account' && smartAccountStatus.status !== 'idle' && (
                                            <div className="mt-4 p-4 bg-base-200 rounded-lg">
                                                <p className="text-sm font-semibold mb-2">Status:</p>
                                                <p className="text-xs text-gray-500">{smartAccountStatus.status}</p>
                                                {smartAccountStatus.memo && (
                                                    <p className="text-xs text-gray-400 mt-2">
                                                        Memo: {smartAccountStatus.memo.substring(0, 20)}...
                                                    </p>
                                                )}
                                            </div>
                                        )}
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
                                            <span className="font-bold">{parseFloat(yesShares).toFixed(2)}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-error">NO Shares</span>
                                            <span className="font-bold">{parseFloat(noShares).toFixed(2)}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span>FXRP Balance</span>
                                            <span className="font-bold">{parseFloat(fxrpBalance).toFixed(2)}</span>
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
