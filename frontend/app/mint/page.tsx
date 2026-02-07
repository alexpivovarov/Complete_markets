"use client";

import { useState } from "react";
import { useAccount, useWriteContract, useWatchContractEvent } from "wagmi";
import { parseEther } from "viem";

const FASSET_MANAGER_ADDRESS = "0x___"; // Your deployed address
const FASSET_MANAGER_ABI = [
    {
        inputs: [
            {
                internalType: "uint256",
                name: "amountXRP",
                type: "uint256",
            },
        ],
        name: "initiateMinting",
        outputs: [],
        stateMutability: "payable",
        type: "function",
    },
    {
        anonymous: false,
        inputs: [
            {
                indexed: true,
                internalType: "address",
                name: "user",
                type: "address",
            },
            {
                indexed: false,
                internalType: "uint256",
                name: "requestId",
                type: "uint256",
            },
            {
                indexed: false,
                internalType: "uint256",
                name: "amountXRP",
                type: "uint256",
            },
        ],
        name: "MintingInitiated",
        type: "event",
    },
    {
        anonymous: false,
        inputs: [
            {
                indexed: true,
                internalType: "address",
                name: "user",
                type: "address",
            },
            {
                indexed: false,
                internalType: "uint256",
                name: "requestId",
                type: "uint256",
            },
        ],
        name: "CollateralReserved",
        type: "event",
    },
    {
        anonymous: false,
        inputs: [
            {
                indexed: true,
                internalType: "address",
                name: "user",
                type: "address",
            },
            {
                indexed: false,
                internalType: "uint256",
                name: "requestId",
                type: "uint256",
            },
            {
                indexed: false,
                internalType: "uint256",
                name: "fxrpReceived",
                type: "uint256",
            },
        ],
        name: "MintingCompleted",
        type: "event",
    },
];

export default function MintPage() {
    const { address } = useAccount();
    const { writeContract } = useWriteContract();

    const [xrpAmount, setXrpAmount] = useState("");
    const [confirmations, setConfirmations] = useState({
        step1: false, // Minting initiated
        step2: false, // Collateral reserved
        step3: false, // FXRP received
    });

    // Listen for Confirmation #1
    useWatchContractEvent({
        address: FASSET_MANAGER_ADDRESS,
        abi: FASSET_MANAGER_ABI,
        eventName: "MintingInitiated",
        onLogs(logs) {
            console.log("Confirmation #1: Minting initiated!", logs);
            setConfirmations((prev) => ({ ...prev, step1: true }));
        },
    });

    // Listen for Confirmation #2
    useWatchContractEvent({
        address: FASSET_MANAGER_ADDRESS,
        abi: FASSET_MANAGER_ABI,
        eventName: "CollateralReserved",
        onLogs(logs) {
            console.log("Confirmation #2: Collateral reserved!", logs);
            setConfirmations((prev) => ({ ...prev, step2: true }));
        },
    });

    // Listen for Confirmation #3
    useWatchContractEvent({
        address: FASSET_MANAGER_ADDRESS,
        abi: FASSET_MANAGER_ABI,
        eventName: "MintingCompleted",
        onLogs(logs) {
            console.log("Confirmation #3: FXRP received!", logs);
            setConfirmations((prev) => ({ ...prev, step3: true }));
        },
    });

    const handleMint = async () => {
        try {
            await writeContract({
                address: FASSET_MANAGER_ADDRESS,
                abi: FASSET_MANAGER_ABI,
                functionName: "initiateMinting",
                args: [parseEther(xrpAmount)],
                value: parseEther("0.01"), // Small FLR for gas
            });
        } catch (error) {
            console.error("Minting failed:", error);
        }
    };

    return (
        <div className="max-w-md mx-auto mt-10 p-6 bg-white rounded-lg shadow">
            <h1 className="text-2xl font-bold mb-6">Mint FXRP from XRP</h1>

            <div className="mb-4">
                <label className="block text-sm font-medium mb-2">XRP Amount</label>
                <input
                    type="number"
                    value={xrpAmount}
                    onChange={(e) => setXrpAmount(e.target.value)}
                    className="w-full px-3 py-2 border rounded"
                    placeholder="100"
                />
            </div>

            <button
                onClick={handleMint}
                disabled={!address || !xrpAmount}
                className="w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700 disabled:bg-gray-300"
            >
                Mint FXRP
            </button>

            {/* The 3 Confirmations - This is what impresses Nick! */}
            <div className="mt-6 space-y-2">
                <div className={`p-3 rounded ${confirmations.step1 ? "bg-green-100" : "bg-gray-100"}`}>
                    {confirmations.step1 ? "✅" : "⏳"} Confirmation #1: Minting transaction submitted
                </div>
                <div className={`p-3 rounded ${confirmations.step2 ? "bg-green-100" : "bg-gray-100"}`}>
                    {confirmations.step2 ? "✅" : "⏳"} Confirmation #2: Collateral reserved
                </div>
                <div className={`p-3 rounded ${confirmations.step3 ? "bg-green-100" : "bg-gray-100"}`}>
                    {confirmations.step3 ? "✅" : "⏳"} Confirmation #3: FXRP received in wallet
                </div>
            </div>
        </div>
    );
}
