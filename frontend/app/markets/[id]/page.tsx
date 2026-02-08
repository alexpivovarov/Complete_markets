'use client';

import { useState, useEffect } from 'react';
import { useAccount } from 'wagmi';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import QRCode from 'react-qr-code';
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
    const { market, tokens, refetch: refetchMarket, isLoading: isLoadingMarket, isError: isMarketError } = useMarketInfo(isNaN(marketId) ? undefined : marketId);
    const { yesShares, noShares, refetch: refetchPosition } = useUserPosition(
        isNaN(marketId) ? undefined : marketId,
        address
    );
    const { balance: fxrpBalance, refetch: refetchBalance } = useFxrpBalance(address);
    const { placeBet, isPending: isPlacingBet, isConfirming, isSuccess, hash } = usePlaceBet();
    const { approve, isPending: isApproving, isSuccess: isApproved } = useApprove();

    // Load from localStorage on mount
    const [selectedOutcome, setSelectedOutcome] = useState<'yes' | 'no'>(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem(`market-${marketId}-outcome`);
            return (saved as 'yes' | 'no') || 'yes';
        }
        return 'yes';
    });
    const [amount, setAmount] = useState(() => {
        if (typeof window !== 'undefined') {
            return localStorage.getItem(`market-${marketId}-amount`) || '';
        }
        return '';
    });
    const [bettingMethod, setBettingMethod] = useState<'direct' | 'smart-account'>(() => {
        if (typeof window !== 'undefined') {
            return (localStorage.getItem(`market-${marketId}-method`) as 'direct' | 'smart-account') || 'direct';
        }
        return 'direct';
    });
    const [xrplAddress, setXrplAddress] = useState(() => {
        if (typeof window !== 'undefined') {
            return localStorage.getItem(`market-${marketId}-xrplAddress`) || '';
        }
        return '';
    });
    const [isCheckingPayment, setIsCheckingPayment] = useState(false);
    const [mintPaymentDetails, setMintPaymentDetails] = useState<{
        agentAddress: string | null;
        amountXRP: string | null;
        paymentReference: string | null;
    }>({
        agentAddress: null,
        amountXRP: null,
        paymentReference: null,
    });
    // Load smartAccountStatus from localStorage
    const loadSmartAccountStatus = () => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem(`market-${marketId}-smartAccountStatus`);
            if (saved) {
                try {
                    return JSON.parse(saved);
                } catch (e) {
                    console.error('Error parsing saved smartAccountStatus:', e);
                }
            }
        }
        return {
            operationId: null,
            status: 'idle',
            memo: null,
            needsMint: false,
            reservationMemo: null,
            reservationOperatorAddress: null,
            agentVault: null,
            startBlock: null,
            mintPaymentDetails: null,
            bettingMemo: null,
            operatorAddress: null,
            personalAccount: null,
        };
    };

    const [smartAccountStatus, setSmartAccountStatus] = useState<{
        operationId: string | null;
        status: string;
        memo: string | null;
        needsMint: boolean;
        reservationMemo: string | null;
        reservationOperatorAddress: string | null;
        agentVault: string | null;
        startBlock: number | null;
        mintPaymentDetails: {
            paymentReference: string | null;
            agentXrplAddress: string | null;
            amountXRP: string | null;
        } | null;
        bettingMemo: string | null;
        operatorAddress: string | null;
        personalAccount: string | null;
    }>(loadSmartAccountStatus);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [bettingError, setBettingError] = useState<string | null>(null);

    // Save to localStorage whenever state changes
    useEffect(() => {
        if (typeof window !== 'undefined') {
            localStorage.setItem(`market-${marketId}-outcome`, selectedOutcome);
        }
    }, [selectedOutcome, marketId]);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            localStorage.setItem(`market-${marketId}-amount`, amount);
        }
    }, [amount, marketId]);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            localStorage.setItem(`market-${marketId}-method`, bettingMethod);
        }
    }, [bettingMethod, marketId]);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            localStorage.setItem(`market-${marketId}-xrplAddress`, xrplAddress);
        }
    }, [xrplAddress, marketId]);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            localStorage.setItem(`market-${marketId}-smartAccountStatus`, JSON.stringify(smartAccountStatus));
        }
    }, [smartAccountStatus, marketId]);

    useEffect(() => {
        if (isNaN(marketId)) {
            setError('Invalid market ID');
            setLoading(false);
            return;
        }

        const loadMarket = async () => {
            try {
                setLoading(true);
                setError(null);
                // Try to fetch from API first as fallback
                try {
                    const apiMarket = await fetchMarket(marketId);
                    // If API succeeds but contract doesn't, we still have data
                    console.log('Market loaded from API:', apiMarket);
                } catch (apiErr) {
                    console.warn('API fetch failed, relying on contract:', apiErr);
                }
                // Refetch from contract
                refetchMarket();
            } catch (err) {
                console.error('Error loading market:', err);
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
        if (!amount) {
            alert('Please enter an amount');
            return;
        }

        if (!xrplAddress) {
            alert('Please enter your XRPL address. This is used to derive your personal account on Flare.');
            return;
        }

        if (parseFloat(amount) <= 0) {
            alert('Amount must be greater than 0');
            return;
        }

        try {
            setSmartAccountStatus(prev => ({ ...prev, status: 'preparing' }));
            setBettingError(null);

            // Convert amount to wei (18 decimals for FXRP)
            const amountValue = parseFloat(amount);
            if (isNaN(amountValue) || amountValue <= 0) {
                throw new Error('Invalid amount');
            }
            const amountInWei = BigInt(Math.floor(amountValue * 1e18)).toString();

            console.log('Preparing betting flow:', {
                marketId,
                isYes: selectedOutcome === 'yes',
                collateralAmount: amountInWei,
                xrplAddress,
            });

            // Call the prepare endpoint - this checks account, registers instruction, provides payment details
            const response = await fetch(`${API_BASE_URL}/api/smart-accounts/bet-prepare`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    marketId: Number(marketId),
                    isYes: selectedOutcome === 'yes',
                    collateralAmount: amountInWei,
                    xrplAddress,
                }),
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Failed to prepare betting flow');
            }

            const result = await response.json();

            setSmartAccountStatus({
                operationId: null,
                status: result.needsMint ? 'awaiting_mint' : 'awaiting_payment',
                memo: result.bettingMemo,
                needsMint: result.needsMint,
                reservationMemo: result.mintingInstructions?.reservationMemo || null,
                reservationOperatorAddress: result.mintingInstructions?.reservationOperatorAddress || null,
                agentVault: result.mintingInstructions?.agentVault || null,
                startBlock: result.mintingInstructions?.startBlock || null,
                mintPaymentDetails: null,
                bettingMemo: result.bettingMemo,
                operatorAddress: result.operatorAddress,
                personalAccount: result.personalAccount,
            });

            if (result.needsMint) {
                alert('⚠️ Your personal account needs FXRP. You\'ll need to mint first. Check the payment instructions below.');
            } else {
                alert('✅ Betting instruction registered! Send the XRPL payment via Xaman wallet to complete your bet.');
            }
        } catch (err) {
            console.error('Smart account betting error:', err);
            const errorMessage = err instanceof Error ? err.message : 'Smart account betting failed';
            setBettingError(errorMessage);
            setSmartAccountStatus(prev => ({ ...prev, status: 'failed' }));
            alert(`Error: ${errorMessage}`);
        }
    };

    const generateXamanQRData = (destination: string, amount: string, memo: string): string => {
        // Xaman QR code format: Use URL format that Xaman can parse
        // Format: xaman://send?destination=...&amount=...&memo=...
        // Fallback: Use a simple text format with all details
        const qrText = `XRPL Payment\nTo: ${destination}\nAmount: ${amount} XRP\nMemo: ${memo}\n\nScan with Xaman app to sign`;
        return qrText;
    };

    const copyToClipboard = (text: string, label: string) => {
        navigator.clipboard.writeText(text).then(() => {
            alert(`✅ ${label} copied to clipboard!`);
        }).catch(() => {
            // Fallback for older browsers
            const textarea = document.createElement('textarea');
            textarea.value = text;
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand('copy');
            document.body.removeChild(textarea);
            alert(`✅ ${label} copied to clipboard!`);
        });
    };

    const resetBettingFlow = () => {
        if (!confirm('Are you sure you want to reset the betting flow? This will clear all progress and you\'ll need to start from Step 1 again.')) {
            return;
        }

        // Clear localStorage
        if (typeof window !== 'undefined') {
            localStorage.removeItem(`market-${marketId}-smartAccountStatus`);
            localStorage.removeItem(`market-${marketId}-amount`);
            localStorage.removeItem(`market-${marketId}-outcome`);
            localStorage.removeItem(`market-${marketId}-method`);
            // Keep XRPL address as it's useful to remember
        }

        // Reset state
        setSmartAccountStatus({
            operationId: null,
            status: 'idle',
            memo: null,
            needsMint: false,
            reservationMemo: null,
            reservationOperatorAddress: null,
            agentVault: null,
            startBlock: null,
            mintPaymentDetails: null,
            bettingMemo: null,
            operatorAddress: null,
            personalAccount: null,
        });

        // Reset amount and outcome (optional - user might want to keep these)
        // setAmount('');
        // setSelectedOutcome('yes');

        alert('✅ Betting flow reset! You can now start fresh from Step 1.');
    };

    const checkPaymentStatus = async () => {
        if (!xrplAddress) {
            alert('Please enter your XRPL address first');
            return;
        }

        try {
            setIsCheckingPayment(true);
            const response = await fetch(`${API_BASE_URL}/api/smart-accounts/check-payment/${xrplAddress}`);

            if (!response.ok) {
                throw new Error('Failed to check payment status');
            }

            const result = await response.json();

            if (result.hasPayment) {
                // Refresh position
                refetchPosition();
                refetchBalance();

                // Update status based on what was found
                const fxrpBalance = BigInt(result.fxrpBalance || '0');
                const yesShares = BigInt(result.yesShares || '0');
                const noShares = BigInt(result.noShares || '0');
                
                if (fxrpBalance > BigInt(0) && smartAccountStatus.status === 'awaiting_mint_payment') {
                    // FXRP was minted, move to betting payment step
                    setSmartAccountStatus(prev => ({ ...prev, status: 'awaiting_payment' }));
                    alert(`✅ Minting complete! You now have ${result.fxrpBalance} FXRP. Proceed to Step 3: Send betting payment.`);
                } else if ((yesShares > BigInt(0) || noShares > BigInt(0)) && smartAccountStatus.status === 'awaiting_payment') {
                    // Bet was placed
                    setSmartAccountStatus(prev => ({ ...prev, status: 'payment_received' }));
                    alert(`✅ Bet placed successfully!\n\nYes Shares: ${result.yesShares}\nNo Shares: ${result.noShares}`);
                } else {
                    setSmartAccountStatus(prev => ({ ...prev, status: 'payment_received' }));
                    alert(`✅ ${result.message}\n\nFXRP Balance: ${result.fxrpBalance}\nYes Shares: ${result.yesShares}\nNo Shares: ${result.noShares}`);
                }
            } else {
                // Only show alert on manual check, not auto-poll
                alert(`⏳ ${result.message}\n\nMake sure you:\n1. Sent the XRPL payment with the correct memo\n2. Wait a few seconds for the transaction to be processed\n3. Try checking again`);
            }
        } catch (err) {
            console.error('Error checking payment:', err);
            alert(`Error: ${err instanceof Error ? err.message : 'Failed to check payment status'}`);
        } finally {
            setIsCheckingPayment(false);
        }
    };

    // Wait for reservation event after Step 1 payment (when awaiting_mint)
    useEffect(() => {
        if (smartAccountStatus.status === 'awaiting_mint' && 
            smartAccountStatus.agentVault && 
            smartAccountStatus.startBlock && 
            xrplAddress &&
            !smartAccountStatus.mintPaymentDetails) {
            
            let retryCount = 0;
            const maxRetries = 12; // Try for up to 2 minutes (12 * 10 seconds)
            let isCancelled = false;
            let timeoutId: NodeJS.Timeout | null = null;
            
            // Wait a few seconds for the XRPL payment to be processed
            const waitForReservation = async () => {
                await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5 seconds initially
                
                const pollReservation = async () => {
                    while (retryCount < maxRetries && !isCancelled) {
                        try {
                            console.log(`[Wait-Reservation] Attempt ${retryCount + 1}/${maxRetries}...`, {
                                xrplAddress,
                                agentVault: smartAccountStatus.agentVault,
                                startBlock: smartAccountStatus.startBlock,
                            });
                            
                            const response = await fetch(`${API_BASE_URL}/api/smart-accounts/wait-reservation`, {
                                method: 'POST',
                                headers: {
                                    'Content-Type': 'application/json',
                                },
                                body: JSON.stringify({
                                    xrplAddress,
                                    agentVault: smartAccountStatus.agentVault,
                                    startBlock: smartAccountStatus.startBlock,
                                }),
                            });
                            
                    if (response.ok) {
                        const result = await response.json();
                        console.log('[Wait-Reservation] Response:', result);
                        
                        if (result.success && result.reservationConfirmed) {
                            // Reservation confirmed! Update status with Step 2 details
                            const newStatus = {
                                ...smartAccountStatus,
                                mintPaymentDetails: {
                                    paymentReference: result.paymentReference,
                                    agentXrplAddress: result.agentXrplAddress,
                                    amountXRP: result.amountXRP,
                                },
                                status: 'awaiting_mint_payment', // New status for Step 2
                            };
                            setSmartAccountStatus(newStatus);
                            console.log('✅ Reservation confirmed! Step 2 details:', result);
                            alert(`✅ Reservation confirmed! Step 2 is now available.`);
                            return; // Success, exit
                        } else {
                            console.log('[Wait-Reservation] Reservation not confirmed yet:', result.message || 'No message');
                            if (result.error) {
                                console.error('[Wait-Reservation] Error:', result.error);
                            }
                            if (result.rawOutput) {
                                console.log('[Wait-Reservation] Raw output:', result.rawOutput);
                            }
                        }
                    } else {
                        const errorText = await response.text();
                        console.error('[Wait-Reservation] HTTP error:', response.status, errorText);
                        try {
                            const errorJson = JSON.parse(errorText);
                            if (errorJson.error) {
                                console.error('[Wait-Reservation] Error details:', errorJson.error);
                            }
                        } catch (e) {
                            // Not JSON, that's okay
                        }
                    }
                        } catch (err) {
                            console.error('[Wait-Reservation] Error:', err);
                        }
                        
                        retryCount++;
                        if (retryCount < maxRetries && !isCancelled) {
                            await new Promise(resolve => {
                                timeoutId = setTimeout(resolve, 10000); // Wait 10 seconds between retries
                            });
                        }
                    }
                    
                    if (retryCount >= maxRetries && !isCancelled) {
                        console.error('[Wait-Reservation] Max retries reached. Reservation may have failed or timed out.');
                        alert('⚠️ Could not confirm reservation after 2 minutes. Please check if Step 1 payment was sent correctly.');
                    }
                };
                
                pollReservation();
            };
            
            waitForReservation();
            
            return () => {
                isCancelled = true;
                if (timeoutId) {
                    clearTimeout(timeoutId);
                }
            };
        }
    }, [smartAccountStatus.status, smartAccountStatus.agentVault, smartAccountStatus.startBlock, xrplAddress, smartAccountStatus.mintPaymentDetails, API_BASE_URL]);

    // Auto-poll payment status when awaiting mint payment or betting payment
    useEffect(() => {
        if ((smartAccountStatus.status === 'awaiting_mint_payment' || smartAccountStatus.status === 'awaiting_payment') && xrplAddress) {
            let pollCount = 0;
            const maxPolls = 60; // Poll for up to 10 minutes (60 * 10 seconds)

            console.log(`[Auto-poll] Starting payment check for XRPL address: ${xrplAddress}, status: ${smartAccountStatus.status}`);

            const interval = setInterval(async () => {
                pollCount++;
                console.log(`[Auto-poll] Check #${pollCount}/${maxPolls} for ${xrplAddress}`);
                
                if (pollCount > maxPolls) {
                    console.log(`[Auto-poll] Max polls reached, stopping`);
                    clearInterval(interval);
                    return;
                }

                // Silent auto-check (no alerts)
                try {
                    const response = await fetch(`${API_BASE_URL}/api/smart-accounts/check-payment/${xrplAddress}`);
                    if (response.ok) {
                        const result = await response.json();
                        console.log(`[Auto-poll] Payment check result:`, result);
                        
                        if (result.hasPayment) {
                            refetchPosition();
                            refetchBalance();

                            const fxrpBalance = BigInt(result.fxrpBalance || '0');
                            const yesShares = BigInt(result.yesShares || '0');
                            const noShares = BigInt(result.noShares || '0');

                            console.log(`[Auto-poll] Balances - FXRP: ${fxrpBalance}, Yes: ${yesShares}, No: ${noShares}`);

                            if (fxrpBalance > BigInt(0) && smartAccountStatus.status === 'awaiting_mint_payment') {
                                // FXRP was minted, move to betting payment step
                                console.log(`[Auto-poll] ✅ FXRP detected! Moving to Step 3 (betting payment)`);
                                setSmartAccountStatus(prev => ({ ...prev, status: 'awaiting_payment' }));
                                clearInterval(interval);
                            } else if ((yesShares > BigInt(0) || noShares > BigInt(0)) && smartAccountStatus.status === 'awaiting_payment') {
                                // Bet was placed
                                console.log(`[Auto-poll] ✅ Bet detected! Moving to completed status`);
                                setSmartAccountStatus(prev => ({ ...prev, status: 'payment_received' }));
                                clearInterval(interval);
                            }
                        } else {
                            console.log(`[Auto-poll] No payment detected yet (hasPayment: false)`);
                        }
                    } else {
                        console.error(`[Auto-poll] HTTP error: ${response.status}`);
                    }
                } catch (err) {
                    // Silent fail on auto-poll
                    console.error('[Auto-poll] Error:', err);
                }
            }, 10000); // Check every 10 seconds

            return () => {
                console.log(`[Auto-poll] Cleanup: stopping polling`);
                clearInterval(interval);
            };
        } else {
            console.log(`[Auto-poll] Not polling - status: ${smartAccountStatus.status}, xrplAddress: ${xrplAddress ? 'set' : 'NOT SET'}`);
        }
    }, [smartAccountStatus.status, xrplAddress, API_BASE_URL, refetchPosition, refetchBalance]);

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

    // Show loading if still loading
    if (loading || isLoadingMarket) {
        return (
            <div className="min-h-screen bg-base-200 pt-20 flex items-center justify-center">
                <div className="text-center">
                    <span className="loading loading-spinner loading-lg"></span>
                    <p className="mt-4 text-gray-500">Loading market data...</p>
                </div>
            </div>
        );
    }

    // Show error if market failed to load (but not betting errors)
    if ((error || isMarketError) && !market) {
        return (
            <div className="min-h-screen bg-base-200 pt-20 flex items-center justify-center">
                <div className="text-center">
                    <h1 className="text-2xl font-bold mb-4">Market Not Found</h1>
                    <p className="text-gray-500 mb-4">
                        {error || isMarketError
                            ? 'Failed to load market data. Please check if the market exists.'
                            : 'Market does not exist'}
                    </p>
                    <div className="space-y-2">
                        <Link href="/markets" className="btn btn-primary rounded-full">
                            Back to Markets
                        </Link>
                        <button
                            onClick={() => {
                                setLoading(true);
                                setError(null);
                                refetchMarket();
                            }}
                            className="btn btn-outline rounded-full ml-2"
                        >
                            Retry
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // If market data is incomplete, show error but still allow viewing
    if (!market || !market.targetPrice || market.targetPrice === '0.0') {
        return (
            <div className="min-h-screen bg-base-200 pt-20 flex items-center justify-center">
                <div className="text-center">
                    <h1 className="text-2xl font-bold mb-4">Market Data Incomplete</h1>
                    <p className="text-gray-500 mb-4">Market data is incomplete. Please try again.</p>
                    <div className="space-y-2">
                        <Link href="/markets" className="btn btn-primary rounded-full">
                            Back to Markets
                        </Link>
                        <button
                            onClick={() => {
                                setLoading(true);
                                setError(null);
                                refetchMarket();
                            }}
                            className="btn btn-outline rounded-full ml-2"
                        >
                            Retry
                        </button>
                    </div>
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
                        <div className="card bg-base-100 shadow-sm border border-base-300/50">
                            <div className="card-body p-8">
                                <div className="flex items-center gap-3 mb-6">
                                    <span className="badge badge-sm bg-gray-100 text-gray-700 border-0 font-medium">{getAssetSymbol()}/USD</span>
                                    {market.isResolved ? (
                                        <span className="badge badge-sm bg-green-50 text-green-700 border-0">
                                            {market.outcome ? 'YES Won' : 'NO Won'}
                                        </span>
                                    ) : (
                                        <span className="badge badge-sm bg-gray-50 text-gray-600 border-0">
                                            {daysLeft}d {hoursLeft}h remaining
                                        </span>
                                    )}
                                </div>

                                <h1 className="text-xl font-semibold mb-3 text-gray-900">{market.description}</h1>
                                <p className="text-sm text-gray-600 leading-relaxed">
                                    Resolves YES if price reaches ${parseFloat(market.targetPrice).toFixed(2)} or higher at expiration.
                                </p>

                                {/* Price Display */}
                                <div className="flex gap-12 mt-8 mb-6">
                                    <div>
                                        <div className="text-sm text-gray-500 mb-1">YES</div>
                                        <div className="text-2xl font-semibold text-gray-900">{(yesPrice * 100).toFixed(1)}%</div>
                                    </div>
                                    <div>
                                        <div className="text-sm text-gray-500 mb-1">NO</div>
                                        <div className="text-2xl font-semibold text-gray-900">{(noPrice * 100).toFixed(1)}%</div>
                                    </div>
                                </div>

                                {/* Progress Bar */}
                                <div className="mt-4">
                                    <div className="flex justify-between text-xs mb-2 text-gray-500">
                                        <span>YES</span>
                                        <span>NO</span>
                                    </div>
                                    <div className="w-full bg-gray-200 rounded-full h-2">
                                        <div
                                            className="bg-gray-700 h-2 rounded-full transition-all duration-300"
                                            style={{ width: `${yesPrice * 100}%` }}
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Market Stats */}
                        <div className="card bg-base-100 shadow-sm border border-base-300/50">
                            <div className="card-body p-8">
                                <h3 className="text-sm font-semibold mb-8 text-gray-900 uppercase tracking-wide">Market Statistics</h3>
                                <div className="grid grid-cols-3 divide-x divide-gray-200">
                                    <div className="pr-6">
                                        <div className="text-xs text-gray-500 mb-3 uppercase tracking-wide">Total Volume</div>
                                        <div className="text-3xl font-semibold text-gray-900">${totalCollateral.toFixed(0)}</div>
                                    </div>
                                    <div className="px-6">
                                        <div className="text-xs text-gray-500 mb-3 uppercase tracking-wide">YES Collateral</div>
                                        <div className="text-3xl font-semibold text-gray-900">${yesCollateral.toFixed(0)}</div>
                                    </div>
                                    <div className="pl-6">
                                        <div className="text-xs text-gray-500 mb-3 uppercase tracking-wide">NO Collateral</div>
                                        <div className="text-3xl font-semibold text-gray-900">${noCollateral.toFixed(0)}</div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Resolution Info */}
                        <div className="card bg-base-100 shadow-sm border border-base-300/50">
                            <div className="card-body p-8">
                                <h3 className="text-sm font-semibold mb-6 text-gray-900">Resolution</h3>
                                <div className="flex items-center gap-4">
                                    <div className="badge badge-sm bg-blue-50 text-blue-700 border-0">FTSO Oracle</div>
                                    <span className="text-sm text-gray-600">
                                        Automatic resolution via Flare Time Series Oracle
                                    </span>
                                </div>
                                <p className="text-xs text-gray-500 mt-5">
                                    Expires: {new Date(market.resolutionTime * 1000).toLocaleString()}
                                </p>
                                {!market.isResolved && Date.now() >= market.resolutionTime * 1000 && (
                                    <button
                                        onClick={handleResolve}
                                        className="btn btn-sm mt-5 bg-gray-900 text-white hover:bg-gray-800 border-0 rounded-lg"
                                    >
                                        Resolve Market
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Trading Panel */}
                    <div className="space-y-6">
                        <div className="card bg-base-100 shadow-sm border border-base-300/50 sticky top-24">
                            <div className="card-body p-8">
                                <h3 className="text-sm font-semibold mb-6 text-gray-900">Place Bet</h3>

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
                                        <div className="grid grid-cols-2 gap-3 mb-6">
                                            <button
                                                onClick={() => setSelectedOutcome('yes')}
                                                className={`btn btn-md rounded-lg border-2 transition-all ${selectedOutcome === 'yes'
                                                    ? 'bg-gray-900 text-white border-gray-900 hover:bg-gray-800'
                                                    : 'bg-white text-gray-700 border-gray-300 hover:border-gray-400'
                                                    }`}
                                            >
                                                YES
                                            </button>
                                            <button
                                                onClick={() => setSelectedOutcome('no')}
                                                className={`btn btn-md rounded-lg border-2 transition-all ${selectedOutcome === 'no'
                                                    ? 'bg-gray-900 text-white border-gray-900 hover:bg-gray-800'
                                                    : 'bg-white text-gray-700 border-gray-300 hover:border-gray-400'
                                                    }`}
                                            >
                                                NO
                                            </button>
                                        </div>

                                        {/* Amount Input */}
                                        <div className="form-control mb-6">
                                            <label className="label">
                                                <span className="label-text text-xs font-medium text-gray-700">Amount (FXRP)</span>
                                                <span className="label-text-alt text-xs text-gray-500">
                                                    Balance: {parseFloat(fxrpBalance).toFixed(2)}
                                                </span>
                                            </label>
                                            <input
                                                type="number"
                                                placeholder="0.00"
                                                className="input input-bordered w-full rounded-lg border-gray-300 focus:border-gray-900 focus:ring-1 focus:ring-gray-900"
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
                                                    value={xrplAddress || ''}
                                                    onChange={(e) => {
                                                        try {
                                                            setXrplAddress(e.target.value);
                                                        } catch (err) {
                                                            console.error('Error setting XRPL address:', err);
                                                            setXrplAddress('');
                                                        }
                                                    }}
                                                />
                                                <label className="label">
                                                    <span className="label-text-alt">
                                                        Your XRPL address - used to derive your personal account on Flare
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
                                                    className="btn btn-block mb-3 bg-white text-gray-700 border-2 border-gray-300 hover:border-gray-400 hover:bg-gray-50 rounded-lg"
                                                    disabled={isApproving || isApproved}
                                                >
                                                    {isApproving ? 'Approving...' : isApproved ? 'Approved ✓' : 'Approve FXRP'}
                                                </button>

                                                <button
                                                    onClick={handlePlaceBet}
                                                    className="btn btn-block bg-gray-900 text-white hover:bg-gray-800 border-0 rounded-lg"
                                                    disabled={isPlacingBet || isConfirming || !amount || !isApproved}
                                                >
                                                    {isPlacingBet || isConfirming ? 'Processing...' : `Bet ${selectedOutcome.toUpperCase()}`}
                                                </button>
                                            </>
                                        )}

                                        {bettingMethod === 'smart-account' && (
                                            <>
                                                {/* Reset Button - Always visible at top when in any step */}
                                                {smartAccountStatus.status !== 'idle' && smartAccountStatus.status !== 'preparing' && (
                                                    <button
                                                        onClick={resetBettingFlow}
                                                        className="btn btn-sm btn-outline btn-error w-full mb-3"
                                                    >
                                                        Reset & Start Over
                                                    </button>
                                                )}

                                                <button
                                                    onClick={handlePlaceBet}
                                                    className={`btn btn-block rounded-full ${selectedOutcome === 'yes' ? 'btn-success' : 'btn-error'}`}
                                                    disabled={smartAccountStatus.status === 'preparing' || smartAccountStatus.status === 'awaiting_mint' || smartAccountStatus.status === 'awaiting_payment' || !amount || !xrplAddress}
                                                >
                                                    {smartAccountStatus.status === 'preparing' ? 'Preparing...' : smartAccountStatus.status === 'awaiting_mint' || smartAccountStatus.status === 'awaiting_payment' ? 'Awaiting Payment' : `Prepare Bet`}
                                                </button>

                                                {/* Payment Instructions */}
                                                {smartAccountStatus.status === 'awaiting_mint' && smartAccountStatus.reservationMemo && (
                                                    <div className="mt-4 p-4 bg-yellow-50 rounded-lg border border-yellow-200">
                                                        <div className="text-sm">
                                                            <div className="font-bold mb-2 text-yellow-800">Step 1: Reserve Collateral (Instruction Fee)</div>
                                                            <div className="mb-2 p-2 bg-red-100 rounded text-xs text-red-800 border border-red-300">
                                                                <strong>⚠️ CRITICAL: You MUST include the Memo!</strong> Without the memo, the payment will be ignored. When sending via Xaman, make sure to add the memo field manually if the QR code doesn't include it.
                                                            </div>
                                                            <div className="mb-2 p-2 bg-yellow-100 rounded text-xs text-yellow-800">
                                                                <strong>💡 Why 1 XRP?</strong> This is the <strong>instruction fee</strong> to reserve collateral for minting. After this completes (~30 seconds), you'll send <strong>{amount} XRP</strong> to actually mint <strong>{amount} FXRP</strong> (Step 2 will appear automatically).
                                                            </div>
                                                            <p className="text-yellow-700 mb-3">Scan this QR code with Xaman app on your phone to sign:</p>

                                                            {/* QR Code */}
                                                            <div className="flex justify-center mb-3">
                                                                <div className="bg-white p-4 rounded-lg">
                                                                    <QRCode
                                                                        value={generateXamanQRData(
                                                                            smartAccountStatus.reservationOperatorAddress || '',
                                                                            '1',
                                                                            smartAccountStatus.reservationMemo || ''
                                                                        )}
                                                                        size={200}
                                                                        level="M"
                                                                    />
                                                                </div>
                                                            </div>

                                                            <div className="text-center mb-3">
                                                                <p className="text-xs text-yellow-700 font-semibold">📱 Scan with Xaman App</p>
                                                                <p className="text-xs text-yellow-600">1. Open Xaman app</p>
                                                                <p className="text-xs text-yellow-600">2. Tap "Scan" or "Send" → "Scan QR"</p>
                                                                <p className="text-xs text-yellow-600">3. Scan the QR code above</p>
                                                                <p className="text-xs text-yellow-600">4. <strong>VERIFY the Memo field is filled</strong> (if empty, copy-paste from below)</p>
                                                                <p className="text-xs text-yellow-600">5. Review and sign on your phone</p>
                                                            </div>

                                                            <div className="text-xs font-mono break-all bg-white p-2 rounded mt-2 space-y-2">
                                                                <div>
                                                                    <div className="font-bold flex items-center justify-between">
                                                                        <span>To:</span>
                                                                        <button
                                                                            onClick={() => copyToClipboard(smartAccountStatus.reservationOperatorAddress || '', 'Address')}
                                                                            className="btn btn-xs btn-ghost"
                                                                        >
                                                                            📋 Copy
                                                                        </button>
                                                                    </div>
                                                                    <div className="break-all">{smartAccountStatus.reservationOperatorAddress}</div>
                                                                </div>
                                                                <div>
                                                                    <div className="font-bold flex items-center justify-between">
                                                                        <span>Amount:</span>
                                                                        <span>1 XRP</span>
                                                                    </div>
                                                                </div>
                                                                <div>
                                                                    <div className="font-bold flex items-center justify-between">
                                                                        <span>Memo: <span className="text-red-600">(REQUIRED!)</span></span>
                                                                        <button
                                                                            onClick={() => copyToClipboard(smartAccountStatus.reservationMemo || '', 'Memo')}
                                                                            className="btn btn-xs btn-ghost"
                                                                        >
                                                                            📋 Copy
                                                                        </button>
                                                                    </div>
                                                                    <div className="break-all bg-red-50 p-2 rounded border border-red-200 font-mono text-xs">{smartAccountStatus.reservationMemo}</div>
                                                                    <p className="text-xs text-red-600 mt-1">⚠️ If Xaman doesn't auto-fill the memo, copy-paste it manually!</p>
                                                                    {smartAccountStatus.reservationMemo && (
                                                                        <div className="text-xs mt-1">
                                                                            {smartAccountStatus.reservationMemo.startsWith('46') ? (
                                                                                <span className="text-green-600">✅ Memo format correct (starts with 46)</span>
                                                                            ) : (
                                                                                <span className="text-red-600">❌ ERROR: Memo should start with '46'! Current: '{smartAccountStatus.reservationMemo.substring(0, 2)}'</span>
                                                                            )}
                                                                            {smartAccountStatus.reservationMemo.length === 62 ? (
                                                                                <span className="text-green-600 ml-2">✅ Length correct (62 chars)</span>
                                                                            ) : (
                                                                                <span className="text-red-600 ml-2">❌ Length wrong: {smartAccountStatus.reservationMemo.length} chars (should be 62)</span>
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                            <p className="text-xs text-yellow-600 mt-2">⚠️ After sending, wait ~30 seconds, then send the mint payment (Step 2 will appear).</p>

                                                            {/* Check Payment Button */}
                                                            <button
                                                                onClick={checkPaymentStatus}
                                                                disabled={isCheckingPayment || !xrplAddress}
                                                                className="btn btn-sm btn-outline btn-warning w-full mt-2"
                                                            >
                                                                {isCheckingPayment ? 'Checking...' : '✓ Check if Payment Received'}
                                                            </button>

                                                        </div>
                                                    </div>
                                                )}

                                                {/* Step 2: Send Mint Payment */}
                                                {smartAccountStatus.status === 'awaiting_mint_payment' && smartAccountStatus.mintPaymentDetails && (
                                                    <div className="mt-4 p-4 bg-green-50 rounded-lg border border-green-200">
                                                        <div className="text-sm">
                                                            <div className="font-bold mb-2 text-green-800">Step 2: Send Mint Payment</div>
                                                            <div className="mb-2 p-2 bg-green-100 rounded text-xs text-green-800">
                                                                <strong>✅ Reservation Confirmed!</strong> Now send the actual XRP amount to mint FXRP.
                                                            </div>
                                                            <p className="text-green-700 mb-3">Scan this QR code with Xaman app on your phone to sign:</p>
                                                            
                                                            {/* QR Code */}
                                                            <div className="flex justify-center mb-3">
                                                                <div className="bg-white p-4 rounded-lg">
                                                                    <QRCode 
                                                                        value={generateXamanQRData(
                                                                            smartAccountStatus.mintPaymentDetails.agentXrplAddress || '', 
                                                                            smartAccountStatus.mintPaymentDetails.amountXRP || '', 
                                                                            smartAccountStatus.mintPaymentDetails.paymentReference || ''
                                                                        )}
                                                                        size={200}
                                                                        level="M"
                                                                    />
                                                                </div>
                                                            </div>
                                                            
                                                            <div className="text-center mb-3">
                                                                <p className="text-xs text-green-700 font-semibold">📱 Scan with Xaman App</p>
                                                                <p className="text-xs text-green-600">1. Open Xaman app</p>
                                                                <p className="text-xs text-green-600">2. Tap "Scan" or "Send" → "Scan QR"</p>
                                                                <p className="text-xs text-green-600">3. Scan the QR code above</p>
                                                                <p className="text-xs text-green-600">4. <strong>VERIFY the Memo field is filled</strong> (if empty, copy-paste from below)</p>
                                                                <p className="text-xs text-green-600">5. Review and sign on your phone</p>
                                                            </div>
                                                            
                                                            <div className="text-xs font-mono break-all bg-white p-2 rounded mt-2 space-y-2 border border-gray-300">
                                                                <div>
                                                                    <div className="font-bold flex items-center justify-between">
                                                                        <span>To:</span>
                                                                        <button
                                                                            onClick={() => copyToClipboard(smartAccountStatus.mintPaymentDetails?.agentXrplAddress || '', 'Address')}
                                                                            className="btn btn-xs btn-ghost"
                                                                        >
                                                                            📋 Copy
                                                                        </button>
                                                                    </div>
                                                                    <div className="break-all text-gray-800">{smartAccountStatus.mintPaymentDetails.agentXrplAddress}</div>
                                                                </div>
                                                                <div>
                                                                    <div className="font-bold flex items-center justify-between">
                                                                        <span>Amount:</span>
                                                                        <span className="text-gray-800">{smartAccountStatus.mintPaymentDetails.amountXRP} XRP</span>
                                                                    </div>
                                                                </div>
                                                                <div>
                                                                    <div className="font-bold flex items-center justify-between">
                                                                        <span>Memo: <span className="text-red-600">(REQUIRED!)</span></span>
                                                                        <button
                                                                            onClick={() => copyToClipboard(smartAccountStatus.mintPaymentDetails?.paymentReference || '', 'Memo')}
                                                                            className="btn btn-xs btn-ghost"
                                                                        >
                                                                            📋 Copy
                                                                        </button>
                                                                    </div>
                                                                    <div className="break-all bg-yellow-50 p-3 rounded border-2 border-yellow-400 text-gray-900 font-bold text-sm mt-1">
                                                                        {smartAccountStatus.mintPaymentDetails.paymentReference}
                                                                    </div>
                                                                    <p className="text-xs text-red-600 mt-1 font-semibold">⚠️ If Xaman doesn't auto-fill the memo, copy-paste it manually!</p>
                                                                </div>
                                                            </div>
                                                            <p className="text-xs text-green-600 mt-2">⚠️ After sending, wait ~60 seconds for FXRP to be minted. Step 3 (betting) will appear automatically.</p>
                                                            
                                                            {!xrplAddress && (
                                                                <div className="mt-2 p-2 bg-yellow-100 rounded border border-yellow-400">
                                                                    <p className="text-xs text-yellow-800 font-semibold">⚠️ XRPL Address Not Set!</p>
                                                                    <p className="text-xs text-yellow-700">Please enter your XRPL address in Step 1 to enable automatic payment detection.</p>
                                                                </div>
                                                            )}
                                                            
                                                            {xrplAddress && (
                                                                <div className="mt-2 p-2 bg-blue-50 rounded border border-blue-200">
                                                                    <p className="text-xs text-blue-700">🔍 Auto-checking payment status every 10 seconds...</p>
                                                                    <p className="text-xs text-blue-600">XRPL Address: {xrplAddress.substring(0, 8)}...{xrplAddress.substring(xrplAddress.length - 8)}</p>
                                                                </div>
                                                            )}
                                                            
                                                            {/* Check Payment Button */}
                                                            <button
                                                                onClick={checkPaymentStatus}
                                                                disabled={isCheckingPayment || !xrplAddress}
                                                                className="btn btn-sm btn-outline btn-success w-full mt-2"
                                                            >
                                                                {isCheckingPayment ? 'Checking...' : '✓ Check if FXRP Minted'}
                                                            </button>

                                                        </div>
                                                    </div>
                                                )}

                                                {smartAccountStatus.status === 'awaiting_payment' && smartAccountStatus.bettingMemo && (
                                                    <div className="mt-4 p-4 bg-blue-50 rounded-lg border border-blue-200">
                                                        <div className="text-sm">
                                                            <div className="font-bold mb-2 text-blue-800">Send Betting Payment</div>
                                                            <div className="mb-2 p-2 bg-blue-100 rounded text-xs text-blue-800">
                                                                <strong>💡 Why 1 XRP?</strong> This is the <strong>instruction fee</strong> to trigger your bet. Your <strong>{amount} FXRP</strong> bet amount is already in your personal account (or will be after minting).
                                                            </div>
                                                            <p className="text-blue-700 mb-3">Scan this QR code with Xaman app on your phone to sign:</p>

                                                            {/* QR Code */}
                                                            <div className="flex justify-center mb-3">
                                                                <div className="bg-white p-4 rounded-lg">
                                                                    <QRCode
                                                                        value={generateXamanQRData(
                                                                            smartAccountStatus.operatorAddress || '',
                                                                            '1',
                                                                            smartAccountStatus.bettingMemo || ''
                                                                        )}
                                                                        size={200}
                                                                        level="M"
                                                                    />
                                                                </div>
                                                            </div>

                                                            <div className="text-center mb-3">
                                                                <p className="text-xs text-blue-700 font-semibold">📱 Scan with Xaman App</p>
                                                                <p className="text-xs text-blue-600">1. Open Xaman app</p>
                                                                <p className="text-xs text-blue-600">2. Tap "Scan" or "Send" → "Scan QR"</p>
                                                                <p className="text-xs text-blue-600">3. Scan the QR code above</p>
                                                                <p className="text-xs text-blue-600">4. <strong>VERIFY the Memo field is filled</strong> (if empty, copy-paste from below)</p>
                                                                <p className="text-xs text-blue-600">5. Review and sign on your phone</p>
                                                            </div>
                                                            
                                                            <div className="text-xs font-mono break-all bg-white p-2 rounded mt-2 space-y-2 border border-gray-300">
                                                                <div>
                                                                    <div className="font-bold flex items-center justify-between">
                                                                        <span>To:</span>
                                                                        <button
                                                                            onClick={() => copyToClipboard(smartAccountStatus.operatorAddress || '', 'Address')}
                                                                            className="btn btn-xs btn-ghost"
                                                                        >
                                                                            📋 Copy
                                                                        </button>
                                                                    </div>
                                                                    <div className="break-all text-gray-800">{smartAccountStatus.operatorAddress}</div>
                                                                </div>
                                                                <div>
                                                                    <div className="font-bold flex items-center justify-between">
                                                                        <span>Amount:</span>
                                                                        <span className="text-gray-800">1 XRP</span>
                                                                    </div>
                                                                </div>
                                                                <div>
                                                                    <div className="font-bold flex items-center justify-between">
                                                                        <span>Memo: <span className="text-red-600">(REQUIRED!)</span></span>
                                                                        <button
                                                                            onClick={() => copyToClipboard(smartAccountStatus.bettingMemo || '', 'Memo')}
                                                                            className="btn btn-xs btn-ghost"
                                                                        >
                                                                            📋 Copy
                                                                        </button>
                                                                    </div>
                                                                    <div className="break-all bg-yellow-50 p-3 rounded border-2 border-yellow-400 text-gray-900 font-bold text-sm mt-1">
                                                                        {smartAccountStatus.bettingMemo}
                                                                    </div>
                                                                    <p className="text-xs text-red-600 mt-1 font-semibold">⚠️ If Xaman doesn't auto-fill the memo, copy-paste it manually!</p>
                                                                </div>
                                                            </div>
                                                            {smartAccountStatus.personalAccount && (
                                                                <p className="text-xs text-blue-600 mt-2">
                                                                    Your personal account: {smartAccountStatus.personalAccount}
                                                                </p>
                                                            )}

                                                        </div>
                                                    </div>
                                                )}
                                            </>
                                        )}

                                        {/* Betting Error */}
                                        {bettingError && (
                                            <div className="mt-4 alert alert-error">
                                                <span>❌ {bettingError}</span>
                                                <button
                                                    className="btn btn-sm btn-ghost"
                                                    onClick={() => setBettingError(null)}
                                                >
                                                    ✕
                                                </button>
                                            </div>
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
                            <div className="card bg-base-100 shadow-sm border border-base-300/50">
                                <div className="card-body p-8">
                                    <h3 className="text-sm font-semibold mb-6 text-gray-900 uppercase tracking-wide">Your Position</h3>
                                    <div className="space-y-4">
                                        <div className="flex justify-between items-center py-3 border-b border-gray-100">
                                            <span className="text-sm text-gray-600">YES Shares</span>
                                            <span className="text-lg font-semibold text-gray-900">{parseFloat(yesShares).toFixed(2)}</span>
                                        </div>
                                        <div className="flex justify-between items-center py-3 border-b border-gray-100">
                                            <span className="text-sm text-gray-600">NO Shares</span>
                                            <span className="text-lg font-semibold text-gray-900">{parseFloat(noShares).toFixed(2)}</span>
                                        </div>
                                        <div className="flex justify-between items-center py-3">
                                            <span className="text-sm text-gray-600">FXRP Balance</span>
                                            <span className="text-lg font-semibold text-gray-900">{parseFloat(fxrpBalance).toFixed(2)}</span>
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
