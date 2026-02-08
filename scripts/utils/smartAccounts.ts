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
        needsMint: requiredAmountFXRP ? fxrpBalance < requiredAmountFXRP : false,
        needsGas: requiredGas ? nativeBalance < requiredGas : false,
    };
}

/**
 * Send XRPL payment with memo
 */
export async function sendXrplMemoPayment(
    xrplWallet: XrplWallet,
    destination: string,
    amountXrp: string,
    memoHex: string
): Promise<string> {
    // Validate and format memo
    let memoData = memoHex;

    // Remove 0x prefix if present
    if (memoData.startsWith("0x") || memoData.startsWith("0X")) {
        memoData = memoData.slice(2);
    }

    // Convert to uppercase
    memoData = memoData.toUpperCase();

    // Validate it's valid hex
    if (!/^[0-9A-F]+$/.test(memoData)) {
        throw new Error(`Invalid memo format: ${memoHex}. Must be valid hex string.`);
    }

    // Ensure even length (hex bytes must be pairs)
    if (memoData.length % 2 !== 0) {
        memoData = "0" + memoData;
    }

    if (memoData.length === 0) {
        throw new Error("Memo cannot be empty");
    }

    const client = new Client(CONFIG.XRPL_RPC, {
        connectionTimeout: 30000,
    });
    await client.connect();
    try {
        const payment: Payment = {
            TransactionType: "Payment",
            Account: xrplWallet.address,
            Destination: destination,
            Amount: xrpToDrops(amountXrp),
            Memos: [{ Memo: { MemoData: memoData } }],
        };
        const prepared = await client.autofill(payment);
        const signed = xrplWallet.sign(prepared);
        const result = await client.submitAndWait(signed.tx_blob);
        if (
            result.result.meta &&
            typeof result.result.meta === "object" &&
            result.result.meta.TransactionResult !== "tesSUCCESS"
        ) {
            throw new Error(`XRPL Payment Failed: ${result.result.meta.TransactionResult}`);
        }
        return signed.hash;
    } finally {
        await client.disconnect();
    }
}

/**
 * Register a custom instruction for betting on CompleteMarkets
 * @param marketId Market ID to bet on
 * @param isYes true for Yes bet, false for No bet
 * @param collateralAmount Amount of FXRP to use as collateral (in wei)
 * @returns Instruction memo hex string and required gas
 */
export async function registerBettingInstruction(
    marketId: number,
    isYes: boolean,
    collateralAmount: bigint
): Promise<{ memo: string; requiredGas: bigint }> {
    console.log(`\n=== Registering Betting Instruction ===`);
    console.log(`Market ID: ${marketId}`);
    console.log(`Bet Type: ${isYes ? "Yes" : "No"}`);
    console.log(`Collateral: ${collateralAmount.toString()} FXRP`);

    const fxrp = new web3.eth.Contract(IERC20_ABI, fxrpTokenAddress);
    const completeMarkets = new web3.eth.Contract(COMPLETE_MARKETS_ABI, completeMarketsAddress);

    // 1. Prepare APPROVE call (Personal Account -> CompleteMarkets)
    // IMPORTANT: Use the personal account address, not the deployer address
    // The instruction will execute from the personal account context
    const approveCallData = fxrp.methods.approve(completeMarketsAddress, collateralAmount.toString()).encodeABI();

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
 * Returns valueUBA and paymentReference needed for step 2
 */
export async function waitForReservationEvent(
    assetManager: any,
    agentVault: string,
    startBlock: number
): Promise<{ valueUBA: bigint; paymentReference: string }> {
    const { web3 } = await import("hardhat");
    const { sleep } = await import("./core");

    console.log("⏳ Waiting for Operator to Execute Reservation...");
    console.log(`   Agent Vault: ${agentVault}`);
    console.log(`   Starting from block: ${startBlock}`);

    let currentFrom = startBlock;
    const MAX_BLOCK_RANGE = 25;
    const MAX_DURATION = 15 * 60 * 1000; // 15 minutes
    const startTime = Date.now();
    let lastCheckedBlock = startBlock;
    let checkCount = 0;

    while (Date.now() - startTime < MAX_DURATION) {
        const latest = await web3.eth.getBlockNumber();

        // If startBlock is too old (more than 200 blocks ago), start from recent blocks
        // This handles cases where the page was refreshed and startBlock is from an old attempt
        if (startBlock < latest - 200) {
            console.log(`\n   ⚠️  Start block ${startBlock} is very old (${latest - startBlock} blocks ago)`);
            console.log(`   Starting scan from recent blocks (${latest - 100} to ${latest})`);
            currentFrom = Math.max(latest - 100, 0); // Start from 100 blocks ago
        } else if (currentFrom < latest - 100) {
            // If we're behind, catch up
            console.log(`\n   Catching up: current block ${currentFrom}, latest ${latest}`);
            currentFrom = Math.max(startBlock, latest - 100); // Don't go before start block
        }

        while (currentFrom <= latest) {
            const currentTo = Math.min(currentFrom + MAX_BLOCK_RANGE, latest);
            checkCount++;

            try {
                // Try with agent filter first
                let events = await assetManager.getPastEvents("CollateralReserved", {
                    fromBlock: currentFrom,
                    toBlock: currentTo,
                    filter: { agentVault: agentVault },
                });

                // If no events with filter, try without filter (broader search)
                if (events.length === 0 && checkCount % 5 === 0) {
                    console.log(`\n   Checking blocks ${currentFrom}-${currentTo} (no filter)...`);
                    events = await assetManager.getPastEvents("CollateralReserved", {
                        fromBlock: currentFrom,
                        toBlock: currentTo,
                    });

                    // Filter manually
                    if (events.length > 0) {
                        events = events.filter(
                            (evt: any) => evt.returnValues.agentVault?.toLowerCase() === agentVault.toLowerCase()
                        );
                    }
                }

                if (events.length > 0) {
                    const evt = events[events.length - 1];
                    console.log(`\n✅ Event Detected in block ${evt.blockNumber}`);
                    console.log(`   Agent: ${evt.returnValues.agentVault}`);
                    console.log(`   Payment Ref: ${evt.returnValues.paymentReference}`);
                    return {
                        valueUBA: BigInt(evt.returnValues.valueUBA),
                        paymentReference: evt.returnValues.paymentReference,
                    };
                }
            } catch (error: any) {
                // Log error but continue
                if (checkCount % 10 === 0) {
                    console.log(`\n   Warning: Error checking events: ${error.message}`);
                }
            }

            lastCheckedBlock = currentTo;
            currentFrom = currentTo + 1;
        }

        // Progress indicator
        if (checkCount % 6 === 0) {
            const elapsed = Math.floor((Date.now() - startTime) / 1000);
            console.log(`\n   Still waiting... (${elapsed}s elapsed, checked up to block ${lastCheckedBlock})`);
        } else {
            process.stdout.write(".");
        }

        await sleep(5000);
    }

    throw new Error(
        `Timeout waiting for reservation event. Checked up to block ${lastCheckedBlock}. Make sure the 1 XRP payment was sent to the operator with the correct memo.`
    );
}

/**
 * Create FXRP minting instruction using smart accounts
 * @param lots Number of lots to mint (1 lot = 10 FXRP)
 * @returns Instruction memo hex string, agent info, and operator address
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
    const reservationInstruction = new FXRPCollateralReservationInstruction({
        walletId: 0,
        value: lots,
        agentVaultId: agentIndex,
    });
    let instructionMemo = reservationInstruction.encode();

    // Remove '0x' prefix if present
    if (instructionMemo.startsWith("0x") || instructionMemo.startsWith("0X")) {
        instructionMemo = instructionMemo.slice(2);
    }

    // Convert to uppercase and ensure valid hex
    instructionMemo = instructionMemo.toUpperCase();

    // Ensure even length (hex bytes must be pairs)
    if (instructionMemo.length % 2 !== 0) {
        instructionMemo = "0" + instructionMemo;
    }

    // CRITICAL: The memo MUST start with '46' for FXRP collateral reservation
    // If it doesn't, prepend '46' and pad to 62 characters total
    // Format: '46' (2 chars) + instruction data (60 chars) = 62 chars total
    if (!instructionMemo.startsWith("46")) {
        console.log(`⚠️  WARNING: Encoded memo doesn't start with '46'!`);
        console.log(`   Raw encoded: ${instructionMemo}`);
        console.log(`   Prepending '46' prefix...`);

        // Remove any leading zeros and prepend '46'
        // The instruction data should be 60 chars, so pad if needed
        const instructionData = instructionMemo.replace(/^0+/, ""); // Remove leading zeros
        instructionMemo = "46" + instructionData.padStart(60, "0");

        // Ensure total length is 62
        if (instructionMemo.length > 62) {
            instructionMemo = instructionMemo.slice(0, 62);
        } else if (instructionMemo.length < 62) {
            instructionMemo = instructionMemo.padEnd(62, "0");
        }
    }

    console.log(`Encoded memo (hex): ${instructionMemo}`);
    console.log(`Memo length: ${instructionMemo.length} characters`);
    console.log(`Memo starts with: ${instructionMemo.substring(0, 2)}`);

    // Validate final format
    if (!instructionMemo.startsWith("46")) {
        throw new Error(
            `❌ Memo encoding failed! Memo should start with '46' but got '${instructionMemo.substring(0, 2)}'`
        );
    }
    if (instructionMemo.length !== 62) {
        throw new Error(`❌ Memo encoding failed! Memo should be 62 chars but got ${instructionMemo.length}`);
    }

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
        const instruction = await masterController.methods.getCustomInstruction(callHash.toString()).call();
        return instruction && instruction.length > 0;
    } catch {
        return false;
    }
}
