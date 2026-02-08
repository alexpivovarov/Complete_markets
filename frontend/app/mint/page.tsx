"use client";

import { useState, useEffect } from "react";
import { useAccount } from "wagmi";
import { API_BASE_URL } from "@/lib/contracts";

interface MintingStatus {
    reservationId: number | null;
    status: "idle" | "initiating" | "awaiting_payment" | "payment_sent" | "processing" | "completed" | "failed";
    paymentAddress: string | null;
    paymentReference: string | null;
    amountXRP: number | null;
    transactionHash: string | null;
    error: string | null;
}

export default function MintPage() {
    const { address, isConnected, isConnecting } = useAccount();
    const [amountXRP, setAmountXRP] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('mint-amountXRP');
            return saved || "10";
        }
        return "10";
    });
    const [manualReservationId, setManualReservationId] = useState("");
    const [manualTxHash, setManualTxHash] = useState("");
    const [isWalletCheckComplete, setIsWalletCheckComplete] = useState(false);
    
    // Load mintingStatus from localStorage on mount
    const loadMintingStatus = (): MintingStatus => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('mint-status');
            if (saved) {
                try {
                    return JSON.parse(saved);
                } catch (e) {
                    console.error('Error parsing saved minting status:', e);
                }
            }
        }
        return {
            reservationId: null,
            status: "idle",
            paymentAddress: null,
            paymentReference: null,
            amountXRP: null,
            transactionHash: null,
            error: null,
        };
    };
    
    const [mintingStatus, setMintingStatus] = useState<MintingStatus>(loadMintingStatus);
    
    // Save to localStorage whenever mintingStatus changes
    useEffect(() => {
        if (typeof window !== 'undefined') {
            localStorage.setItem('mint-status', JSON.stringify(mintingStatus));
        }
    }, [mintingStatus]);
    
    // Save amountXRP to localStorage
    useEffect(() => {
        if (typeof window !== 'undefined') {
            localStorage.setItem('mint-amountXRP', amountXRP);
        }
    }, [amountXRP]);
    
    // Restart function to reset everything
    const restartConversion = () => {
        const resetStatus: MintingStatus = {
            reservationId: null,
            status: "idle",
            paymentAddress: null,
            paymentReference: null,
            amountXRP: null,
            transactionHash: null,
            error: null,
        };
        setMintingStatus(resetStatus);
        if (typeof window !== 'undefined') {
            localStorage.setItem('mint-status', JSON.stringify(resetStatus));
        }
    };

    // Wait for wallet connection check to complete before showing UI
    useEffect(() => {
        // Small delay to ensure wagmi has finished checking connection
        const timer = setTimeout(() => {
            setIsWalletCheckComplete(true);
        }, 100);

        return () => clearTimeout(timer);
    }, []);

    const initiateMinting = async () => {
        if (!isConnected || !address) {
            alert("Please connect your wallet first");
            return;
        }

        if (!amountXRP || parseFloat(amountXRP) < 10) {
            alert("Minimum amount is 10 XRP (1 lot)");
            return;
        }

        try {
            setMintingStatus((prev) => ({ ...prev, status: "initiating", error: null }));

            const response = await fetch(`${API_BASE_URL}/api/mint/initiate`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    amountXRP: parseFloat(amountXRP),
                    userAddress: address,
                }),
            }).catch((err) => {
                throw new Error(`Network error: ${err.message}. Make sure backend is running on ${API_BASE_URL}`);
            });

            if (!response.ok) {
                const errorText = await response.text();
                let error;
                try {
                    error = JSON.parse(errorText);
                } catch {
                    error = { error: errorText || "Failed to initiate minting" };
                }
                throw new Error(error.error || "Failed to initiate minting");
            }

            const data = await response.json();
            const reservationId = data.reservationId;

            setMintingStatus({
                reservationId: reservationId,
                status: "awaiting_payment",
                paymentAddress: data.paymentAddress,
                paymentReference: data.paymentReference,
                amountXRP: data.amountXRP,
                transactionHash: null,
                error: null,
            });

            // Automatically send payment after reservation is created
            setTimeout(async () => {
                try {
                    const paymentResponse = await fetch(`${API_BASE_URL}/api/mint/send-payment/${reservationId}`, {
                        method: "POST",
                    }).catch((err) => {
                        throw new Error(
                            `Network error: ${err.message}. Make sure backend is running on ${API_BASE_URL}`
                        );
                    });

                    if (!paymentResponse.ok) {
                        const errorText = await paymentResponse.text();
                        let error;
                        try {
                            error = JSON.parse(errorText);
                        } catch {
                            error = { error: errorText || "Failed to send payment" };
                        }

                        if (error.error && error.error.includes("tecUNFUNDED_PAYMENT")) {
                            throw new Error("Backend XRPL account has insufficient funds. Please fund the account.");
                        }

                        throw new Error(error.error || "Failed to send payment");
                    }

                    const paymentData = await paymentResponse.json();
                    setMintingStatus((prev) => ({
                        ...prev,
                        status: "payment_sent",
                        transactionHash: paymentData.transactionHash,
                    }));

                    // Automatically execute minting after payment
                    // Wait 3 minutes for FDC proof, then poll every 30 seconds
                    console.log("Payment sent, will execute minting after FDC proof is ready (3-5 minutes)...");

                    setTimeout(() => {
                        let attempts = 0;
                        const maxAttempts = 20; // 20 attempts * 30 seconds = 10 minutes max

                        const pollInterval = setInterval(async () => {
                            attempts++;
                            console.log(`Attempting to execute minting (attempt ${attempts}/${maxAttempts})...`);

                            try {
                                const executeResponse = await fetch(
                                    `${API_BASE_URL}/api/mint/execute/${reservationId}`,
                                    {
                                        method: "POST",
                                        headers: {
                                            "Content-Type": "application/json",
                                        },
                                    }
                                );

                                if (executeResponse.ok) {
                                    const executeData = await executeResponse.json();
                                    if (executeData.status === "completed") {
                                        clearInterval(pollInterval);
                                        setMintingStatus((prev) => ({
                                            ...prev,
                                            status: "completed",
                                            transactionHash: executeData.transactionHash || prev.transactionHash,
                                            error: null,
                                        }));
                                        return;
                                    } else if (executeData.status === "failed") {
                                        clearInterval(pollInterval);
                                        setMintingStatus((prev) => ({
                                            ...prev,
                                            status: "failed",
                                            error: executeData.error || "Minting failed",
                                        }));
                                        return;
                                    }
                                    // If still processing, continue polling
                                } else {
                                    const errorText = await executeResponse.text();
                                    if (
                                        !errorText.includes("not found") &&
                                        !errorText.includes("not ready") &&
                                        !errorText.includes("FDC")
                                    ) {
                                        // Real error, stop polling
                                        clearInterval(pollInterval);
                                        setMintingStatus((prev) => ({
                                            ...prev,
                                            status: "failed",
                                            error: errorText || "Minting execution failed",
                                        }));
                                        return;
                                    }
                                    // Otherwise, continue polling (proof not ready yet)
                                }
                            } catch (err) {
                                console.error("Minting attempt failed:", err);
                                if (attempts >= maxAttempts) {
                                    clearInterval(pollInterval);
                                    setMintingStatus((prev) => ({
                                        ...prev,
                                        status: "failed",
                                        error: "Minting execution timed out. The FDC proof may not be ready yet. Please try again later.",
                                    }));
                                }
                            }
                        }, 30000); // Poll every 30 seconds
                    }, 180000); // Wait 3 minutes before first attempt
                } catch (err) {
                    setMintingStatus((prev) => ({
                        ...prev,
                        status: "failed",
                        error: err instanceof Error ? err.message : "Unknown error",
                    }));
                }
            }, 1000);
        } catch (err) {
            setMintingStatus((prev) => ({
                ...prev,
                status: "failed",
                error: err instanceof Error ? err.message : "Unknown error",
            }));
        }
    };

    const sendPayment = async () => {
        if (!mintingStatus.reservationId) return;

        try {
            setMintingStatus((prev) => ({ ...prev, status: "payment_sent", error: null }));

            const response = await fetch(`${API_BASE_URL}/api/mint/send-payment/${mintingStatus.reservationId}`, {
                method: "POST",
            }).catch((err) => {
                throw new Error(`Network error: ${err.message}. Make sure backend is running on ${API_BASE_URL}`);
            });

            if (!response.ok) {
                const errorText = await response.text();
                let error;
                try {
                    error = JSON.parse(errorText);
                } catch {
                    error = { error: errorText || "Failed to send payment" };
                }

                // Check for specific errors
                if (error.error && error.error.includes("tecUNFUNDED_PAYMENT")) {
                    throw new Error(
                        "Backend XRPL account has insufficient funds. Please fund the account or use Xaman wallet to send XRP manually."
                    );
                }

                throw new Error(error.error || "Failed to send payment");
            }

            const data = await response.json();
            setMintingStatus((prev) => ({
                ...prev,
                status: "payment_sent",
                transactionHash: data.transactionHash,
            }));

            // Automatically execute minting after payment
            // Wait 3 minutes for FDC proof, then poll every 30 seconds
            console.log("Payment sent, will execute minting after FDC proof is ready (3-5 minutes)...");

            const reservationId = mintingStatus.reservationId || data.reservationId;

            // Start polling after initial wait
            setTimeout(() => {
                let attempts = 0;
                const maxAttempts = 20; // 20 attempts * 30 seconds = 10 minutes max

                const pollInterval = setInterval(async () => {
                    attempts++;
                    console.log(`Attempting to execute minting (attempt ${attempts}/${maxAttempts})...`);

                    // Use the reservation ID from the payment response
                    const currentReservationId = reservationId;
                    if (!currentReservationId) {
                        clearInterval(pollInterval);
                        return;
                    }

                    try {
                        // Call execute endpoint
                        const executeResponse = await fetch(
                            `${API_BASE_URL}/api/mint/execute/${currentReservationId}`,
                            {
                                method: "POST",
                                headers: {
                                    "Content-Type": "application/json",
                                },
                            }
                        ).catch((err) => {
                            throw new Error(`Network error: ${err.message}`);
                        });

                        if (executeResponse.ok) {
                            const executeData = await executeResponse.json();
                            if (executeData.status === "completed") {
                                clearInterval(pollInterval);
                                setMintingStatus((prev) => ({
                                    ...prev,
                                    status: "completed",
                                    transactionHash: executeData.transactionHash || prev.transactionHash,
                                    error: null,
                                }));
                                return;
                            } else if (executeData.status === "failed") {
                                clearInterval(pollInterval);
                                setMintingStatus((prev) => ({
                                    ...prev,
                                    status: "failed",
                                    error: executeData.error || "Minting failed",
                                }));
                                return;
                            }
                            // If still processing, continue polling
                        } else {
                            // If error is not "proof not ready", might be a real error
                            const errorText = await executeResponse.text();
                            if (
                                !errorText.includes("not found") &&
                                !errorText.includes("not ready") &&
                                !errorText.includes("FDC") &&
                                !errorText.includes("404")
                            ) {
                                // Real error, stop polling
                                clearInterval(pollInterval);
                                setMintingStatus((prev) => ({
                                    ...prev,
                                    status: "failed",
                                    error: errorText || "Minting execution failed",
                                }));
                                return;
                            }
                            // Otherwise, continue polling (proof not ready yet)
                        }
                    } catch (err) {
                        console.error("Minting attempt failed:", err);
                        if (attempts >= maxAttempts) {
                            clearInterval(pollInterval);
                            setMintingStatus((prev) => ({
                                ...prev,
                                status: "failed",
                                error: "Minting execution timed out. The FDC proof may not be ready yet. Please try again later or use manual completion.",
                            }));
                        }
                    }
                }, 30000); // Poll every 30 seconds
            }, 180000); // Wait 3 minutes before first attempt
        } catch (err) {
            setMintingStatus((prev) => ({
                ...prev,
                status: "failed",
                error: err instanceof Error ? err.message : "Unknown error",
            }));
        }
    };

    const executeMinting = async () => {
        // Use manual values if provided, otherwise use status
        const reservationId = manualReservationId ? parseInt(manualReservationId) : mintingStatus.reservationId;
        if (!reservationId) {
            alert("Please provide a Reservation ID");
            return;
        }

        try {
            setMintingStatus((prev) => ({ ...prev, status: "processing", error: null }));

            const response = await fetch(`${API_BASE_URL}/api/mint/execute/${reservationId}`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    xrplTransactionHash: manualTxHash || mintingStatus.transactionHash,
                }),
            }).catch((err) => {
                throw new Error(`Network error: ${err.message}. Make sure backend is running on ${API_BASE_URL}`);
            });

            if (!response.ok) {
                const errorText = await response.text();
                let error;
                try {
                    error = JSON.parse(errorText);
                } catch {
                    error = { error: errorText || "Failed to execute minting" };
                }
                throw new Error(error.error || "Failed to execute minting");
            }

            const data = await response.json();
            setMintingStatus((prev) => ({
                ...prev,
                status: data.status === "completed" ? "completed" : "failed",
                transactionHash: data.transactionHash || prev.transactionHash,
                error: data.status === "completed" ? null : data.message || "Minting failed",
            }));
        } catch (err) {
            setMintingStatus((prev) => ({
                ...prev,
                status: "failed",
                error: err instanceof Error ? err.message : "Unknown error",
            }));
        }
    };

    const checkStatus = async () => {
        if (!mintingStatus.reservationId) return;

        try {
            const response = await fetch(`${API_BASE_URL}/api/mint/status/${mintingStatus.reservationId}`);
            if (response.ok) {
                const data = await response.json();
                setMintingStatus((prev) => ({
                    ...prev,
                    status: data.status,
                    transactionHash: data.transactionHash || prev.transactionHash,
                    error: data.error || null,
                }));
            }
        } catch (err) {
            console.error("Failed to check status:", err);
        }
    };

    return (
        <div className="min-h-screen bg-base-200 pt-20">
            <div className="container mx-auto px-4 py-8 max-w-2xl">
                <div className="card bg-base-100 shadow-lg">
                    <div className="card-body">
                        <div className="flex justify-between items-center mb-6">
                            <div>
                                <h1 className="card-title text-3xl mb-2">Convert XRP to FXRP</h1>
                                <p className="text-gray-500">
                                    Convert your XRP to FXRP (FAsset) using Flare's trustless FAssets system. Minimum: 10 XRP (1
                                    lot).
                                </p>
                            </div>
                            {mintingStatus.status !== "idle" && (
                                <button
                                    onClick={restartConversion}
                                    className="btn btn-outline btn-error btn-sm rounded-full"
                                >
                                    Restart
                                </button>
                            )}
                        </div>

                        {/* Only show wallet warning after connection check is complete */}
                        {isWalletCheckComplete && !isConnected && !isConnecting && (
                            <div className="alert alert-warning mb-6">
                                <span>⚠️ Please connect your wallet to continue</span>
                            </div>
                        )}

                        {/* Status Indicator - Show current stage */}
                        {mintingStatus.status !== "idle" && (
                            <div className="mb-6">
                                <div className="alert alert-info">
                                    <div className="flex items-center gap-2">
                                        <span className="font-semibold">Current Stage:</span>
                                        <span>
                                            {mintingStatus.status === "initiating" && "🔄 Initiating..."}
                                            {mintingStatus.status === "awaiting_payment" && "⏳ Step 1: Awaiting Payment"}
                                            {mintingStatus.status === "payment_sent" && "✅ Step 2: Payment Sent"}
                                            {mintingStatus.status === "processing" && "🔄 Step 3: Processing Minting"}
                                            {mintingStatus.status === "completed" && "🎉 Completed!"}
                                            {mintingStatus.status === "failed" && "❌ Failed"}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Step 1: Input Amount */}
                        {mintingStatus.status === "idle" && (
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
                                    disabled={!isConnected || mintingStatus.status === "initiating"}
                                    className="btn btn-primary btn-lg w-full rounded-full"
                                >
                                    {mintingStatus.status === "initiating" ? (
                                        <>
                                            <span className="loading loading-spinner"></span>
                                            Initiating...
                                        </>
                                    ) : (
                                        "Start Conversion"
                                    )}
                                </button>
                            </div>
                        )}

                        {/* Step 2: Automatic Processing */}
                        {mintingStatus.status === "awaiting_payment" && (
                            <div className="space-y-4">
                                <div className="alert alert-success">
                                    <span>✅ Step 1: Reservation created</span>
                                </div>
                                
                                {mintingStatus.reservationId && (
                                    <div className="card bg-base-200">
                                        <div className="card-body">
                                            <h3 className="card-title text-lg">Reservation ID</h3>
                                            <p className="font-mono">{mintingStatus.reservationId}</p>
                                        </div>
                                    </div>
                                )}

                                <div className="text-center">
                                    <span className="loading loading-spinner loading-lg"></span>
                                    <p className="mt-4 text-gray-500">Sending XRP payment automatically...</p>
                                </div>
                            </div>
                        )}

                        {/* Step 3: Processing */}
                        {(mintingStatus.status === "payment_sent" || mintingStatus.status === "processing") && (
                            <div className="space-y-4">
                                <div className="alert alert-success">
                                    <span>✅ Step 2: XRP payment sent!</span>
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

                                <div className="alert alert-info">
                                    <span>🔄 Step 3: Waiting for FDC proof (3-5 minutes)...</span>
                                </div>

                                <div className="text-center">
                                    <span className="loading loading-spinner loading-lg"></span>
                                    <p className="mt-4 text-gray-500">
                                        Minting will execute automatically. Please wait...
                                    </p>
                                </div>

                                <div className="progress progress-primary w-full">
                                    <div className="progress-bar" style={{ width: "60%" }}></div>
                                </div>

                                <button onClick={checkStatus} className="btn btn-outline w-full rounded-full">
                                    Check Status
                                </button>
                            </div>
                        )}

                        {/* Manual Completion (only shown if automatic flow fails) */}
                        {mintingStatus.status === "failed" &&
                            mintingStatus.error &&
                            !mintingStatus.error.includes("insufficient funds") && (
                                <div className="space-y-4">
                                    <div className="alert alert-warning">
                                        <span>
                                            ⚠️ If you already sent XRP but minting failed, complete it manually:
                                        </span>
                                    </div>

                                    <div className="card bg-base-200">
                                        <div className="card-body">
                                            <h3 className="card-title text-lg mb-4">Manual Completion</h3>

                                            <div className="form-control mb-4">
                                                <label className="label">
                                                    <span className="label-text">Reservation ID</span>
                                                </label>
                                                <input
                                                    type="text"
                                                    placeholder="e.g., 25915985"
                                                    className="input input-bordered"
                                                    value={manualReservationId}
                                                    onChange={(e) => setManualReservationId(e.target.value)}
                                                />
                                                <label className="label">
                                                    <span className="label-text-alt">
                                                        From browser console or backend logs
                                                    </span>
                                                </label>
                                            </div>

                                            <div className="form-control mb-4">
                                                <label className="label">
                                                    <span className="label-text">XRPL Transaction Hash</span>
                                                </label>
                                                <input
                                                    type="text"
                                                    placeholder="e.g., 863F34FC..."
                                                    className="input input-bordered"
                                                    value={manualTxHash}
                                                    onChange={(e) => setManualTxHash(e.target.value)}
                                                />
                                                <label className="label">
                                                    <span className="label-text-alt">
                                                        From XRPL explorer or payment confirmation
                                                    </span>
                                                </label>
                                            </div>

                                            <button
                                                onClick={async () => {
                                                    if (!manualReservationId || !manualTxHash) {
                                                        alert("Please enter both Reservation ID and Transaction Hash");
                                                        return;
                                                    }
                                                    setMintingStatus((prev) => ({
                                                        ...prev,
                                                        reservationId: parseInt(manualReservationId),
                                                        transactionHash: manualTxHash,
                                                        status: "processing",
                                                    }));
                                                    // Update the status and try to execute
                                                    const tempStatus = { ...mintingStatus };
                                                    tempStatus.reservationId = parseInt(manualReservationId);
                                                    tempStatus.transactionHash = manualTxHash;
                                                    setMintingStatus(tempStatus);
                                                    await executeMinting();
                                                }}
                                                className="btn btn-primary w-full rounded-full"
                                            >
                                                Complete Minting
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}

                        {/* Step 4: Completed */}
                        {mintingStatus.status === "completed" && (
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
                                    onClick={restartConversion}
                                    className="btn btn-primary w-full rounded-full"
                                >
                                    Convert More XRP
                                </button>
                            </div>
                        )}

                        {/* Error State */}
                        {mintingStatus.status === "failed" && mintingStatus.error && (
                            <div className="space-y-4">
                                <div className="alert alert-error">
                                    <span>❌ {mintingStatus.error}</span>
                                </div>

                                {mintingStatus.error.includes("insufficient funds") && (
                                    <div className="alert alert-warning">
                                        <div>
                                            <p className="font-semibold mb-2">⚠️ Backend account needs funding</p>
                                            <p className="text-sm mb-2">
                                                The backend XRPL account doesn't have enough XRP for automatic payments.
                                            </p>
                                            <p className="text-sm">
                                                Please contact support or fund the backend account to enable automatic
                                                conversions.
                                            </p>
                                        </div>
                                    </div>
                                )}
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
