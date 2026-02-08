/**
 * Smart Account Utilities for Complete Markets
 * Handles minting and betting via XRPL payments triggered by smart accounts
 */

import { web3 } from "hardhat";
import { Client, Wallet as XrplWallet, xrpToDrops, Payment } from "xrpl";
import { FXRPCollateralReservationInstruction } from "@flarenetwork/smart-accounts-encoder";
import * as fs from "fs";
import * as path from "path";
import { getAssetManagerFXRP } from "./getters";
import { completeMarketsAddress, fxrpTokenAddress } from "../completeMarkets/deploys";

// ABIs
const MASTER_ACCOUNT_CONTROLLER_ABI = JSON.parse(
    fs.readFileSync(path.join(__dirname, "../abi/MasterAccountController.json"), "utf-8")
).abi;

const IERC20_ABI = [
    {
        constant: false,
        inputs: [
            { name: "_spender", type: "address" },
            { name: "_value", type: "uint256" },
        ],
        name: "approve",
        outputs: [{ name: "", type: "bool" }],
        type: "function",
    },
    {
        constant: true,
        inputs: [{ name: "_owner", type: "address" }],
        name: "balanceOf",
        outputs: [{ name: "balance", type: "uint256" }],
        type: "function",
    },
];

const COMPLETE_MARKETS_ABI = [
    {
        constant: false,
        inputs: [
            { name: "marketId", type: "uint256" },
            { name: "isYes", type: "bool" },
            { name: "collateralAmount", type: "uint256" },
        ],
        name: "placeBet",
        outputs: [],
        type: "function",
    },
];

// Configuration
const CONFIG = {
    MASTER_ACCOUNT_CONTROLLER: "0xa7bc2aC84DB618fde9fa4892D1166fFf75D36FA6", // Coston2
    XRPL_RPC: "wss://s.altnet.rippletest.net:51233",
} as const;

export type CustomInstruction = {
    targetContract: string;
    value: bigint;
    data: string;
};

/**
 * Get Master Account Controller contract instance
 */
export function getMasterController() {
    return new web3.eth.Contract(MASTER_ACCOUNT_CONTROLLER_ABI, CONFIG.MASTER_ACCOUNT_CONTROLLER);
}

/**
 * Get personal account address for an XRPL address
 */
export async function getPersonalAccount(xrplAddress: string): Promise<string> {
    const masterController = getMasterController();
    return await masterController.methods.getPersonalAccount(xrplAddress).call();
}

/**
 * Check personal account status (balance, gas, etc.)
 */
export async function checkPersonalAccount(xrplAddress: string, requiredAmountFXRP?: bigint, requiredGas?: bigint) {
    const masterController = getMasterController();
    const personalAccountAddr = await masterController.methods.getPersonalAccount(xrplAddress).call();

    const hasAccount = personalAccountAddr !== "0x0000000000000000000000000000000000000000";

    let fxrpBalance = 0n;
    let nativeBalance = 0n;

    if (hasAccount) {
        const fxrp = new web3.eth.Contract(IERC20_ABI, fxrpTokenAddress);
        fxrpBalance = BigInt(await fxrp.methods.balanceOf(personalAccountAddr).call());
        nativeBalance = BigInt(await web3.eth.getBalance(personalAccountAddr));
    }

    return {
        personalAccountAddr,
        hasAccount,
        fxrpBalance,
        nativeBalance,
        needsMint: !hasAccount || (requiredAmountFXRP ? fxrpBalance < requiredAmountFXRP : false),
        needsGas: requiredGas ? nativeBalance < requiredGas : false,
    };
}

/**
 * Register a custom betting instruction
 * Returns the memo to include in XRPL payment
 */
export async function registerBettingInstruction(
    marketId: number,
    isYes: boolean,
    collateralAmount: bigint
): Promise<{ memo: string; requiredGas: bigint }> {
    const completeMarkets = new web3.eth.Contract(COMPLETE_MARKETS_ABI, completeMarketsAddress);

    // 1. Prepare APPROVE call (Personal Account -> FXRP Token)
    const approveCallData = new web3.eth.Contract(IERC20_ABI, fxrpTokenAddress)
        .methods.approve(completeMarketsAddress, collateralAmount.toString())
        .encodeABI();

    console.log("Approve Call Details:");
    console.log(`  Target: ${fxrpTokenAddress}`);
    console.log(`  Spender: ${completeMarketsAddress}`);
    console.log(`  Amount: ${collateralAmount.toString()} wei`);
    console.log(`  Call Data: ${approveCallData}\n`);

    const instructionApprove: CustomInstruction = {
        targetContract: fxrpTokenAddress,
        value: 0n,
        data: approveCallData,
    };

    // 2. Prepare PLACE_BET call (Personal Account -> CompleteMarkets)
    const placeBetCallData = completeMarkets.methods.placeBet(marketId, isYes, collateralAmount.toString()).encodeABI();

    console.log("PlaceBet Call Details:");
    console.log(`  Target: ${completeMarketsAddress}`);
    console.log(`  Market ID: ${marketId}`);
    console.log(`  Is Yes: ${isYes}`);
    console.log(`  Collateral: ${collateralAmount.toString()} wei`);
    console.log(`  Call Data: ${placeBetCallData}\n`);

    const instructionBet: CustomInstruction = {
        targetContract: completeMarketsAddress,
        value: 0n,
        data: placeBetCallData,
    };

    // 3. Bundle & Register
    const atomicInstruction: CustomInstruction[] = [instructionApprove, instructionBet];
    const masterController = getMasterController();
    const accounts = await web3.eth.getAccounts();

    console.log("Submitting registration tx...");
    await masterController.methods.registerCustomInstruction(atomicInstruction).send({ from: accounts[0] });

    const encodedInstructionBN = await masterController.methods.encodeCustomInstruction(atomicInstruction).call();
    let instructionHash = BigInt(encodedInstructionBN).toString(16);
    if (instructionHash.length % 2 !== 0) instructionHash = "0" + instructionHash;

    console.log("✅ Instruction Registered.");
    // Build final memo: "99" (custom instruction code) + hash padded to 60 chars
    const finalMemo = "99" + instructionHash.padStart(60, "0");
    console.log("Final XRPL Memo:", finalMemo);

    // Estimate gas (approximate)
    const requiredGas = BigInt(200_000); // Approximate gas for approve + placeBet

    return { memo: finalMemo, requiredGas };
}

/**
 * Wait for reservation event after sending reservation instruction
 * FIXED: More robust event detection with proper filtering
 */
export async function waitForReservationEvent(
    assetManager: any,
    agentVault: string,
    startBlock: number,
    xrplAddress: string
): Promise<{ valueUBA: bigint; paymentReference: string }> {
    const { web3 } = await import("hardhat");
    const { sleep } = await import("./core");

    console.log("⏳ Waiting for Operator to Execute Reservation...");
    console.log(`   Agent Vault: ${agentVault}`);
    console.log(`   XRPL Address: ${xrplAddress}`);
    console.log(`   Starting from block: ${startBlock}`);

    const latest = await web3.eth.getBlockNumber();
    const scanFromBlock = Math.max(startBlock, latest - 5000); // Wide scan
    console.log(`   Scanning from block ${scanFromBlock} to ${latest} (${latest - scanFromBlock} blocks)`);

    const MAX_DURATION = 10 * 60 * 1000; // 10 minutes
    const startTime = Date.now();
    let checkCount = 0;

    // Get personal account (minter) - will be created on first transaction
    let personalAccount: string | null = null;
    try {
        personalAccount = await getPersonalAccount(xrplAddress);
        if (personalAccount !== "0x0000000000000000000000000000000000000000") {
            console.log(`   Personal Account (Minter): ${personalAccount}`);
        } else {
            console.log(`   Personal account not created yet (will be created on first transaction)`);
        }
    } catch (error) {
        console.log(`   Could not get personal account yet: ${error}`);
    }

    // Poll for events
    while (Date.now() - startTime < MAX_DURATION) {
        const currentLatest = await web3.eth.getBlockNumber();
        checkCount++;

        try {
            // First: Scan without filters to see if ANY events exist
            const allEvents = await assetManager.getPastEvents("CollateralReserved", {
                fromBlock: scanFromBlock,
                toBlock: currentLatest,
            });

            if (allEvents.length === 0 && checkCount === 1) {
                console.log(`   ⚠️  No CollateralReserved events found in range. This could mean:`);
                console.log(`      1. Wrong network/AssetManager`);
                console.log(`      2. Operator not processing payments`);
                console.log(`      3. Payment not sent yet`);
            }

            // Filter by minter if personal account exists
            let matchingEvents: any[] = [];
            if (personalAccount && personalAccount !== "0x0000000000000000000000000000000000000000") {
                matchingEvents = allEvents.filter(
                    (evt: any) => evt.returnValues.minter?.toLowerCase() === personalAccount!.toLowerCase()
                );
            }

            // If no minter match, try agent vault filter
            if (matchingEvents.length === 0) {
                matchingEvents = allEvents.filter(
                    (evt: any) => evt.returnValues.agentVault?.toLowerCase() === agentVault.toLowerCase()
                );
            }

            if (matchingEvents.length > 0) {
                const evt = matchingEvents[matchingEvents.length - 1]; // Get latest
                console.log(`\n✅ Event Detected in block ${evt.blockNumber}`);
                console.log(`   Agent: ${evt.returnValues.agentVault}`);
                console.log(`   Minter: ${evt.returnValues.minter || "N/A"}`);
                console.log(`   Payment Ref: ${evt.returnValues.paymentReference}`);
                return {
                    valueUBA: BigInt(evt.returnValues.valueUBA),
                    paymentReference: evt.returnValues.paymentReference,
                };
            }

            // Progress update
            if (checkCount % 6 === 0) {
                const elapsed = Math.floor((Date.now() - startTime) / 1000);
                console.log(`   Still waiting... (${elapsed}s elapsed, ${allEvents.length} total events found)`);
            } else {
                process.stdout.write(".");
            }
        } catch (error: any) {
            if (checkCount % 10 === 0) {
                console.log(`\n   Warning: Error checking events: ${error.message}`);
            }
        }

        await sleep(5000); // Wait 5 seconds between checks
    }

    throw new Error(
        `Timeout waiting for reservation event after ${Math.floor((Date.now() - startTime) / 1000)}s. ` +
        `Make sure: (1) XRPL payment was sent with correct memo (raw hex bytes), (2) Operator is processing payments.`
    );
}

/**
 * Create FXRP minting instruction using smart accounts
 * FIXED: Ensures memo is exactly 62 chars, starts with 46, and is proper hex
 */
export async function createMintingInstruction(lots: number): Promise<{
    instructionMemo: string;
    agentVault: string;
    agentXrplAddress: string;
    operatorAddress: string;
}> {
    console.log(`\n=== Creating Minting Instruction ===`);
    console.log(`Lots: ${lots}`);

    const assetManager = await getAssetManagerFXRP();
    const masterController = getMasterController();
    const operatorAddress = await masterController.methods.xrplProviderWallet().call();

    const agents = await assetManager.getAvailableAgentsDetailedList(0, 20);
    const agentIndex = agents._agents.findIndex((a) => BigInt(a.freeCollateralLots) >= BigInt(lots));
    if (agentIndex === -1) throw new Error("No agents available");
    const agent = agents._agents[agentIndex];
    console.log(`Selected Agent: ${agent.agentVault} (index: ${agentIndex})`);

    const agentInfo = await assetManager.getAgentInfo(agent.agentVault);
    const agentXrplAddress = agentInfo.underlyingAddressString;

    // Encode mint instruction using smart-accounts-encoder library
    // CRITICAL: Match the working example from bridgeViaSmartAccount.ts
    // The encode() method returns hex with 0x prefix - we just remove it
    const reservationInstruction = new FXRPCollateralReservationInstruction({
        walletId: 0,
        value: lots,
        agentVaultId: agentIndex,
    });
    
    // Get encoded instruction and remove 0x prefix (matches working example)
    let rawEncoded = reservationInstruction.encode().slice(2).toUpperCase();
    
    console.log(`Raw encoded from library (${rawEncoded.length} chars): ${rawEncoded.substring(0, 20)}...`);
    
    // CRITICAL: The memo MUST be exactly 62 characters and start with "46"
    // Format: "46" (2 chars) + instruction data (60 chars) = 62 total
    
    let instructionMemo: string;
    
    // Check if it already starts with "46"
    if (rawEncoded.startsWith("46")) {
        // Already has "46" prefix - FORCE to exactly 62 chars
        instructionMemo = rawEncoded.slice(0, 62); // Take first 62 chars (truncate if longer)
        if (instructionMemo.length < 62) {
            instructionMemo = instructionMemo.padEnd(62, "0"); // Pad if shorter
        }
        console.log(`✅ Memo already starts with '46', length adjusted to 62`);
    } else {
        // Doesn't start with "46" - prepend it
        console.log(`⚠️  Encoded memo doesn't start with '46' - prepending it`);
        console.log(`   First 4 chars: ${rawEncoded.substring(0, 4)}`);
        
        // Remove leading zeros, prepend "46", pad to 60 chars
        const data = rawEncoded.replace(/^0+/, "");
        // Build: "46" + 60 chars of data = 62 total
        instructionMemo = "46" + data.padStart(60, "0");
        
        // FORCE to exactly 62 chars
        instructionMemo = instructionMemo.slice(0, 62); // Truncate if longer
        if (instructionMemo.length < 62) {
            instructionMemo = instructionMemo.padEnd(62, "0"); // Pad if shorter
        }
    }
    
    // ABSOLUTE FINAL CHECK: MUST be exactly 62 (no exceptions)
    if (instructionMemo.length !== 62) {
        // Force it one more time
        instructionMemo = instructionMemo.slice(0, 62).padEnd(62, "0");
        if (instructionMemo.length !== 62) {
            throw new Error(`❌ CRITICAL: Failed to create 62-char memo. Got ${instructionMemo.length} chars: ${instructionMemo}`);
        }
    }
    
    // Final validation - MUST pass all checks
    if (!instructionMemo.startsWith("46")) {
        throw new Error(`❌ Memo must start with '46' but got '${instructionMemo.substring(0, 2)}'`);
    }
    if (instructionMemo.length !== 62) {
        throw new Error(`❌ Memo must be 62 chars but got ${instructionMemo.length}`);
    }
    if (!/^[0-9A-F]{62}$/.test(instructionMemo)) {
        throw new Error(`❌ Memo contains invalid hex characters`);
    }

    console.log(`✅ Final memo: ${instructionMemo}`);
    console.log(`   Length: ${instructionMemo.length} chars`);
    console.log(`   Starts with: ${instructionMemo.substring(0, 2)}`);
    console.log(`   Format: Valid hex, 62 chars, starts with 46`);

    return {
        instructionMemo,
        agentVault: agent.agentVault,
        agentXrplAddress,
        operatorAddress,
    };
}

/**
 * Get operator address (where to send XRPL payments)
 */
export async function getOperatorAddress(): Promise<string> {
    const masterController = getMasterController();
    return await masterController.methods.xrplProviderWallet().call();
}

/**
 * Check if a custom instruction is already registered
 */
export async function isInstructionRegistered(instructionHash: string): Promise<boolean> {
    const masterController = getMasterController();
    const callHash = BigInt("0x" + instructionHash);
    try {
        const registered = await masterController.methods.isCustomInstructionRegistered(callHash).call();
        return registered;
    } catch {
        return false;
    }
}
