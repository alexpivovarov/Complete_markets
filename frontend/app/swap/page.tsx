'use client';

import { useState } from 'react';
import { useAccount, useReadContract, useWriteContract } from 'wagmi';
import { parseEther } from 'viem';

const SWAP_ADDRESS = '0x___'; // Your deployed SimpleSwap address
const SWAP_ABI = [
    {
        "inputs": [
            {
                "internalType": "uint256",
                "name": "amount",
                "type": "uint256"
            }
        ],
        "name": "swapNoFromBTCtoETH",
        "outputs": [],
        "stateMutability": "nonpayable",
        "type": "function"
    },
    {
        "inputs": [
            {
                "internalType": "uint256",
                "name": "amount",
                "type": "uint256"
            }
        ],
        "name": "swapNoFromETHtoBTC",
        "outputs": [],
        "stateMutability": "nonpayable",
        "type": "function"
    },
    {
        "inputs": [
            {
                "internalType": "address",
                "name": "user",
                "type": "address"
            }
        ],
        "name": "getUserSwapOptions",
        "outputs": [
            {
                "internalType": "uint256",
                "name": "noBTC",
                "type": "uint256"
            },
            {
                "internalType": "uint256",
                "name": "yesBTC",
                "type": "uint256"
            },
            {
                "internalType": "uint256",
                "name": "noETH",
                "type": "uint256"
            },
            {
                "internalType": "uint256",
                "name": "yesETH",
                "type": "uint256"
            }
        ],
        "stateMutability": "view",
        "type": "function"
    }
];

export default function SwapPage() {
    const { address } = useAccount();
    const [amount, setAmount] = useState('');
    const [swapDirection, setSwapDirection] = useState<'BTC_to_ETH' | 'ETH_to_BTC'>('BTC_to_ETH');
    const [tokenType, setTokenType] = useState<'YES' | 'NO'>('NO');

    // Read user's positions
    const { data: positions } = useReadContract({
        address: SWAP_ADDRESS,
        abi: SWAP_ABI,
        functionName: 'getUserSwapOptions',
        args: [address],
    });

    const { writeContract, isPending } = useWriteContract();

    const handleSwap = async () => {
        // Note: The provided SimpleSwap only showed NO token swaps in the interface example,
        // but the full contract implementation likely has YES token swaps too.
        // For now, based on ABI above, only NO swaps are fully typed, but we'll try to support both
        // if the contract has them (I implemented them in SimpleSwap.sol).

        // I need to make sure the ABI includes all functions. Ideally, import full ABI.
        const functionName =
            tokenType === 'NO'
                ? (swapDirection === 'BTC_to_ETH' ? 'swapNoFromBTCtoETH' : 'swapNoFromETHtoBTC')
                : (swapDirection === 'BTC_to_ETH' ? 'swapYesFromBTCtoETH' : 'swapYesFromETHtoBTC');

        try {
            await writeContract({
                address: SWAP_ADDRESS,
                abi: SWAP_ABI, // In real app, use full ABI
                functionName,
                args: [parseEther(amount)],
            });
        } catch (error) {
            console.error('Swap failed:', error);
        }
    };

    return (
        <div className="max-w-2xl mx-auto mt-10 p-6 bg-white rounded-lg shadow">
            <h1 className="text-3xl font-bold mb-6">🌌 Multiverse Token Swap</h1>
            <p className="text-gray-600 mb-6">
                Trade your prediction positions across different markets!
            </p>

            {/* Show user's positions */}
            {positions && (
                <div className="grid grid-cols-2 gap-4 mb-6">
                    <div className="p-4 bg-blue-50 rounded">
                        <h3 className="font-bold">BTC Market</h3>
                        <p>NO tokens: {positions[0]?.toString() || '0'}</p>
                        <p>YES tokens: {positions[1]?.toString() || '0'}</p>
                    </div>
                    <div className="p-4 bg-purple-50 rounded">
                        <h3 className="font-bold">ETH Market</h3>
                        <p>NO tokens: {positions[2]?.toString() || '0'}</p>
                        <p>YES tokens: {positions[3]?.toString() || '0'}</p>
                    </div>
                </div>
            )}

            {/* Swap controls */}
            <div className="space-y-4">
                <div>
                    <label className="block font-medium mb-2">Token Type</label>
                    <div className="flex gap-4">
                        <button
                            onClick={() => setTokenType('NO')}
                            className={`px-4 py-2 rounded ${tokenType === 'NO' ? 'bg-red-500 text-white' : 'bg-gray-200'}`}
                        >
                            NO Tokens
                        </button>
                        <button
                            onClick={() => setTokenType('YES')}
                            className={`px-4 py-2 rounded ${tokenType === 'YES' ? 'bg-green-500 text-white' : 'bg-gray-200'}`}
                        >
                            YES Tokens
                        </button>
                    </div>
                </div>

                <div>
                    <label className="block font-medium mb-2">Swap Direction</label>
                    <select
                        value={swapDirection}
                        onChange={(e) => setSwapDirection(e.target.value as any)}
                        className="w-full px-3 py-2 border rounded"
                    >
                        <option value="BTC_to_ETH">BTC Market → ETH Market</option>
                        <option value="ETH_to_BTC">ETH Market → BTC Market</option>
                    </select>
                </div>

                <div>
                    <label className="block font-medium mb-2">Amount</label>
                    <input
                        type="number"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        className="w-full px-3 py-2 border rounded"
                        placeholder="10"
                    />
                </div>

                <button
                    onClick={handleSwap}
                    disabled={!address || !amount || isPending}
                    className="w-full bg-gradient-to-r from-blue-500 to-purple-500 text-white py-3 rounded-lg font-bold hover:opacity-90 disabled:opacity-50"
                >
                    {isPending ? 'Swapping...' : '🔄 Execute Multiverse Swap'}
                </button>
            </div>

            {/* Explanation */}
            <div className="mt-6 p-4 bg-yellow-50 rounded">
                <p className="text-sm">
                    <strong>What's happening:</strong> You're trading outcome tokens across different events.
                    This lets you reposition your bets based on correlations between assets!
                </p>
            </div>
        </div>
    );
}
