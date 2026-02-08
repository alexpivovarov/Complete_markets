"use client";

import { useState, useEffect } from "react";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

export default function TestAPIPage() {
    const [markets, setMarkets] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [mintingStatus, setMintingStatus] = useState<any>(null);

    // Test API connection
    const testConnection = async () => {
        try {
            const response = await fetch(`${API_BASE_URL}/health`);
            const data = await response.json();
            alert(`✅ API Connected! Status: ${data.status}`);
        } catch (err: any) {
            alert(`❌ API Error: ${err.message}`);
        }
    };

    // Fetch markets
    const fetchMarkets = async () => {
        setLoading(true);
        setError(null);
        try {
            const response = await fetch(`${API_BASE_URL}/api/markets`);
            const data = await response.json();
            setMarkets(data.markets || []);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    // Initiate XRP → FXRP conversion
    const initiateMinting = async () => {
        const amountXRP = prompt("Enter XRP amount to convert:");
        if (!amountXRP) return;

        setLoading(true);
        try {
            const response = await fetch(`${API_BASE_URL}/api/mint/initiate`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    amountXRP,
                    userAddress: "0x0000000000000000000000000000000000000000", // Replace with user's address
                }),
            });

            const data = await response.json();
            if (response.ok) {
                setMintingStatus(data);
                alert(
                    `✅ Minting initiated!\nReservation ID: ${data.reservationId}\nSend ${data.amountXRP} XRP to ${data.paymentAddress}\nMemo: ${data.paymentReference}`
                );
            } else {
                alert(`❌ Error: ${data.error}`);
            }
        } catch (err: any) {
            alert(`❌ Error: ${err.message}`);
        } finally {
            setLoading(false);
        }
    };

    // Create market
    const createMarket = async () => {
        const description = prompt("Market description (e.g., 'Will XRP be > $0.60?'):");
        if (!description) return;

        const targetPrice = prompt("Target price (e.g., 0.6):");
        if (!targetPrice) return;

        const hours = prompt("Resolution time in hours (e.g., 24):");
        if (!hours) return;

        const resolutionTime = Math.floor(Date.now() / 1000) + parseInt(hours) * 3600;

        setLoading(true);
        try {
            const response = await fetch(`${API_BASE_URL}/api/markets/create`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    description,
                    feedId: "XRP/USD",
                    targetPrice,
                    resolutionTime,
                }),
            });

            const data = await response.json();
            if (response.ok) {
                alert(`✅ Market created! Market ID: ${data.marketId}`);
                fetchMarkets();
            } else {
                alert(`❌ Error: ${data.error}`);
            }
        } catch (err: any) {
            alert(`❌ Error: ${err.message}`);
        } finally {
            setLoading(false);
        }
    };

    // Place bet
    const placeBet = async (marketId: number) => {
        const isYes = confirm("Place YES bet? (Cancel for NO)");
        const amount = prompt("FXRP amount to bet:");
        if (!amount) return;

        setLoading(true);
        try {
            const response = await fetch(`${API_BASE_URL}/api/markets/${marketId}/bet`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    isYes,
                    collateralAmount: amount,
                    userAddress: "0x0000000000000000000000000000000000000000", // Replace with user's address
                }),
            });

            const data = await response.json();
            if (response.ok) {
                alert(`✅ Bet placed! Shares: ${data.shares}`);
                fetchMarkets();
            } else {
                alert(`❌ Error: ${data.error}`);
            }
        } catch (err: any) {
            alert(`❌ Error: ${err.message}`);
        } finally {
            setLoading(false);
        }
    };

    // Resolve market
    const resolveMarket = async (marketId: number) => {
        if (!confirm(`Resolve market ${marketId}?`)) return;

        setLoading(true);
        try {
            const response = await fetch(`${API_BASE_URL}/api/markets/${marketId}/resolve`, {
                method: "POST",
            });

            const data = await response.json();
            if (response.ok) {
                alert(`✅ Market resolved! Outcome: ${data.outcome ? "YES" : "NO"}\nPrice: $${data.currentPrice}`);
                fetchMarkets();
            } else {
                alert(`❌ Error: ${data.error}`);
            }
        } catch (err: any) {
            alert(`❌ Error: ${err.message}`);
        } finally {
            setLoading(false);
        }
    };

    // Get FTSO price
    const getPrice = async () => {
        try {
            const response = await fetch(`${API_BASE_URL}/api/prices/XRP%2FUSD`);
            const data = await response.json();
            alert(`XRP/USD Price: $${data.price}`);
        } catch (err: any) {
            alert(`❌ Error: ${err.message}`);
        }
    };

    useEffect(() => {
        fetchMarkets();
    }, []);

    return (
        <div className="max-w-4xl mx-auto p-6">
            <h1 className="text-3xl font-bold mb-6">Complete Markets API Tester</h1>

            {/* Connection Test */}
            <div className="mb-6 p-4 bg-gray-100 rounded">
                <h2 className="text-xl font-semibold mb-2">API Connection</h2>
                <button onClick={testConnection} className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700">
                    Test Connection
                </button>
                <p className="text-sm text-gray-600 mt-2">API URL: {API_BASE_URL}</p>
            </div>

            {/* XRP → FXRP Conversion */}
            <div className="mb-6 p-4 bg-blue-50 rounded">
                <h2 className="text-xl font-semibold mb-2">1. XRP → FXRP Conversion</h2>
                <button
                    onClick={initiateMinting}
                    disabled={loading}
                    className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 disabled:bg-gray-400"
                >
                    Initiate Minting
                </button>
                {mintingStatus && (
                    <div className="mt-4 p-3 bg-white rounded">
                        <p>
                            <strong>Reservation ID:</strong> {mintingStatus.reservationId}
                        </p>
                        <p>
                            <strong>Send:</strong> {mintingStatus.amountXRP} XRP
                        </p>
                        <p>
                            <strong>To:</strong> {mintingStatus.paymentAddress}
                        </p>
                        <p>
                            <strong>Memo:</strong> {mintingStatus.paymentReference}
                        </p>
                    </div>
                )}
            </div>

            {/* Market Operations */}
            <div className="mb-6 p-4 bg-purple-50 rounded">
                <h2 className="text-xl font-semibold mb-2">2. Market Operations</h2>
                <div className="flex gap-2 mb-4">
                    <button
                        onClick={createMarket}
                        disabled={loading}
                        className="px-4 py-2 bg-purple-600 text-white rounded hover:bg-purple-700 disabled:bg-gray-400"
                    >
                        Create Market
                    </button>
                    <button
                        onClick={getPrice}
                        className="px-4 py-2 bg-yellow-600 text-white rounded hover:bg-yellow-700"
                    >
                        Get XRP Price (FTSO)
                    </button>
                    <button
                        onClick={fetchMarkets}
                        disabled={loading}
                        className="px-4 py-2 bg-gray-600 text-white rounded hover:bg-gray-700 disabled:bg-gray-400"
                    >
                        Refresh Markets
                    </button>
                </div>
            </div>

            {/* Markets List */}
            <div className="mb-6">
                <h2 className="text-xl font-semibold mb-4">Markets ({markets.length})</h2>
                {loading && <p>Loading...</p>}
                {error && <p className="text-red-600">Error: {error}</p>}
                {markets.length === 0 && !loading && <p className="text-gray-600">No markets yet. Create one above!</p>}
                {markets.map((market) => (
                    <div key={market.marketId} className="mb-4 p-4 border rounded">
                        <h3 className="font-semibold">{market.description}</h3>
                        <p className="text-sm text-gray-600">
                            Target: ${market.targetPrice} | Resolves:{" "}
                            {new Date(market.resolutionTime * 1000).toLocaleString()}
                        </p>
                        <p className="text-sm">
                            YES: {market.totalYesCollateral} FXRP | NO: {market.totalNoCollateral} FXRP
                        </p>
                        <p className="text-sm">
                            Status: {market.isResolved ? `Resolved (${market.outcome ? "YES" : "NO"} won)` : "Active"}
                        </p>
                        <div className="mt-2 flex gap-2">
                            <button
                                onClick={() => placeBet(market.marketId)}
                                disabled={loading || market.isResolved}
                                className="px-3 py-1 bg-green-600 text-white rounded text-sm hover:bg-green-700 disabled:bg-gray-400"
                            >
                                Place Bet
                            </button>
                            {!market.isResolved && (
                                <button
                                    onClick={() => resolveMarket(market.marketId)}
                                    disabled={loading}
                                    className="px-3 py-1 bg-red-600 text-white rounded text-sm hover:bg-red-700 disabled:bg-gray-400"
                                >
                                    Resolve (FTSO)
                                </button>
                            )}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
