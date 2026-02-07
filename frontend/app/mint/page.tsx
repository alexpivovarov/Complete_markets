'use client';

import { useState } from 'react';
import { useAccount } from 'wagmi';
import { API_BASE_URL } from '@/lib/contracts';

interface MintingStatus {
    reservationId: number | null;
    status: 'idle' | 'initiating' | 'awaiting_payment' | 'payment_sent' | 'processing' | 'completed' | 'failed';
    paymentAddress: string | null;
    paymentReference: string | null;
    amountXRP: number | null;
    transactionHash: string | null;
    error: string | null;
}

export default function MintPage() {
    const { address, isConnected } = useAccount();
    const [amountXRP, setAmountXRP] = useState('10');
    const [mintingStatus, setMintingStatus] = useState<MintingStatus>({
        reservationId: null,
        status: 'idle',
        paymentAddress: null,
        paymentReference: null,
        amountXRP: null,
        transactionHash: null,
        error: null,
    });

    const initiateMinting = async () => {
        if (!isConnected || !address) {
            alert('Please connect your wallet first');
            return;
        }

        if (!amountXRP || parseFloat(amountXRP) < 10) {
            alert('Minimum amount is 10 XRP (1 lot)');
            return;
        }

        try {
            setMintingStatus(prev => ({ ...prev, status: 'initiating', error: null }));

            const response = await fetch(`${API_BASE_URL}/api/mint/initiate`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    amountXRP: parseFloat(amountXRP),
                    userAddress: address,
                }),
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Failed to initiate minting');
            }

            const data = await response.json();
            setMintingStatus({
                reservationId: data.reservationId,
                status: 'awaiting_payment',
                paymentAddress: data.paymentAddress,
                paymentReference: data.paymentReference,
                amountXRP: data.amountXRP,
                transactionHash: null,
                error: null,
            });
        } catch (err) {
            setMintingStatus(prev => ({
                ...prev,
                status: 'failed',
                error: err instanceof Error ? err.message : 'Unknown error',
            }));
        }
    };

    const sendPayment = async () => {
        if (!mintingStatus.reservationId) return;

        try {
            setMintingStatus(prev => ({ ...prev, status: 'payment_sent', error: null }));

            const response = await fetch(`${API_BASE_URL}/api/mint/send-payment/${mintingStatus.reservationId}`, {
                method: 'POST',
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Failed to send payment');
            }

            const data = await response.json();
            setMintingStatus(prev => ({
                ...prev,
                status: 'payment_sent',
                transactionHash: data.transactionHash,
            }));

            // Automatically execute minting after payment
            setTimeout(() => {
                executeMinting();
            }, 2000);
        } catch (err) {
            setMintingStatus(prev => ({
                ...prev,
                status: 'failed',
                error: err instanceof Error ? err.message : 'Unknown error',
            }));
        }
    };

    const executeMinting = async () => {
        if (!mintingStatus.reservationId) return;

        try {
            setMintingStatus(prev => ({ ...prev, status: 'processing', error: null }));

            const response = await fetch(`${API_BASE_URL}/api/mint/execute/${mintingStatus.reservationId}`, {
                method: 'POST',
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Failed to execute minting');
            }

            const data = await response.json();
            setMintingStatus(prev => ({
                ...prev,
                status: data.status === 'completed' ? 'completed' : 'failed',
                transactionHash: data.transactionHash || prev.transactionHash,
                error: data.status === 'completed' ? null : data.message || 'Minting failed',
            }));
        } catch (err) {
            setMintingStatus(prev => ({
                ...prev,
                status: 'failed',
                error: err instanceof Error ? err.message : 'Unknown error',
            }));
        }
    };

    const checkStatus = async () => {
        if (!mintingStatus.reservationId) return;

        try {
            const response = await fetch(`${API_BASE_URL}/api/mint/status/${mintingStatus.reservationId}`);
            if (response.ok) {
                const data = await response.json();
                setMintingStatus(prev => ({
                    ...prev,
                    status: data.status,
                    transactionHash: data.transactionHash || prev.transactionHash,
                    error: data.error || null,
                }));
            }
        } catch (err) {
            console.error('Failed to check status:', err);
        }
    };

    return (
        <div className="min-h-screen bg-base-200 pt-20">
            <div className="container mx-auto px-4 py-8 max-w-2xl">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <h1 className="card-title text-3xl mb-6">Convert XRP to FXRP</h1>
                        <p className="text-gray-500 mb-6">
                            Convert your XRP to FXRP (FAsset) using Flare's trustless FAssets system. 
                            Minimum: 10 XRP (1 lot).
                        </p>

                        {!isConnected && (
                            <div className="alert alert-warning mb-6">
                                <span>⚠️ Please connect your wallet to continue</span>
                            </div>
                        )}

                        {/* Step 1: Input Amount */}
                        {mintingStatus.status === 'idle' && (
                            <div className="space-y-4">
                                <div className="form-control">
                                    <label className="label">
                                        <span className="label-text">Amount (XRP)</span>
                                    </label>
                                    <input
                                        type="number"
                                        placeholder="10"
                                        className="input input-bordered"
                                        value={amountXRP}
                                        onChange={(e) => setAmountXRP(e.target.value)}
                                        min="10"
                                        step="10"
                                    />
                                    <label className="label">
                                        <span className="label-text-alt">Minimum: 10 XRP (1 lot)</span>
                                    </label>
                                </div>

                                <button
                                    onClick={initiateMinting}
                                    disabled={!isConnected || mintingStatus.status === 'initiating'}
                                    className="btn btn-primary btn-lg w-full rounded-full"
                                >
                                    {mintingStatus.status === 'initiating' ? (
                                        <>
                                            <span className="loading loading-spinner"></span>
                                            Initiating...
                                        </>
                                    ) : (
                                        'Start Conversion'
                                    )}
                                </button>
                            </div>
                        )}

                        {/* Step 2: Payment Instructions */}
                        {mintingStatus.status === 'awaiting_payment' && (
                            <div className="space-y-4">
                                <div className="alert alert-info">
                                    <span>📝 Step 1: Reservation created</span>
                                </div>

                                <div className="card bg-base-200">
                                    <div className="card-body">
                                        <h3 className="card-title text-lg">Payment Details</h3>
                                        <div className="space-y-2 text-sm">
                                            <div>
                                                <span className="font-semibold">Amount:</span>{' '}
                                                {mintingStatus.amountXRP} XRP
                                            </div>
                                            <div>
                                                <span className="font-semibold">Address:</span>{' '}
                                                <code className="bg-base-300 px-2 py-1 rounded">
                                                    {mintingStatus.paymentAddress}
                                                </code>
                                            </div>
                                            <div>
                                                <span className="font-semibold">Memo:</span>{' '}
                                                <code className="bg-base-300 px-2 py-1 rounded">
                                                    {mintingStatus.paymentReference}
                                                </code>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <button
                                    onClick={sendPayment}
                                    className="btn btn-primary btn-lg w-full rounded-full"
                                >
                                    Send XRP Payment Automatically
                                </button>
                            </div>
                        )}

                        {/* Step 3: Processing */}
                        {(mintingStatus.status === 'payment_sent' || mintingStatus.status === 'processing') && (
                            <div className="space-y-4">
                                <div className="alert alert-success">
                                    <span>✅ Payment sent! Processing minting...</span>
                                </div>

                                {mintingStatus.transactionHash && (
                                    <div className="card bg-base-200">
                                        <div className="card-body">
                                            <h3 className="card-title text-lg">XRPL Transaction</h3>
                                            <a
                                                href={`https://testnet.xrpl.org/transactions/${mintingStatus.transactionHash}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="link link-primary"
                                            >
                                                View on Explorer
                                            </a>
                                        </div>
                                    </div>
                                )}

                                <div className="text-center">
                                    <span className="loading loading-spinner loading-lg"></span>
                                    <p className="mt-4 text-gray-500">This may take 3-5 minutes...</p>
                                </div>

                                <button
                                    onClick={checkStatus}
                                    className="btn btn-outline w-full rounded-full"
                                >
                                    Check Status
                                </button>
                            </div>
                        )}

                        {/* Step 4: Completed */}
                        {mintingStatus.status === 'completed' && (
                            <div className="space-y-4">
                                <div className="alert alert-success">
                                    <span>🎉 FXRP minted successfully!</span>
                                </div>

                                {mintingStatus.transactionHash && (
                                    <div className="card bg-base-200">
                                        <div className="card-body">
                                            <h3 className="card-title text-lg">Flare Transaction</h3>
                                            <a
                                                href={`https://coston2-explorer.flare.network/tx/${mintingStatus.transactionHash}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="link link-primary"
                                            >
                                                View on Explorer
                                            </a>
                                        </div>
                                    </div>
                                )}

                                <button
                                    onClick={() => {
                                        setMintingStatus({
                                            reservationId: null,
                                            status: 'idle',
                                            paymentAddress: null,
                                            paymentReference: null,
                                            amountXRP: null,
                                            transactionHash: null,
                                            error: null,
                                        });
                                    }}
                                    className="btn btn-primary w-full rounded-full"
                                >
                                    Convert More XRP
                                </button>
                            </div>
                        )}

                        {/* Error State */}
                        {mintingStatus.status === 'failed' && mintingStatus.error && (
                            <div className="alert alert-error">
                                <span>❌ {mintingStatus.error}</span>
                            </div>
                        )}

                        {/* How It Works */}
                        <div className="divider"></div>
                        <div className="space-y-2">
                            <h3 className="font-semibold">How It Works</h3>
                            <ol className="list-decimal list-inside space-y-1 text-sm text-gray-500">
                                <li>Reserve collateral on XRPL</li>
                                <li>Send XRP payment to agent with memo</li>
                                <li>Wait for FDC proof (3-5 minutes)</li>
                                <li>Execute minting on Flare</li>
                                <li>Receive FXRP in your wallet</li>
                            </ol>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

