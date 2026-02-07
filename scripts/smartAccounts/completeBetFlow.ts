/**
 * Complete Smart Account Betting Flow
 * 
 * This script orchestrates the complete flow:
 * 1. Reserve collateral (if needed)
 * 2. Make the mint payment (if needed)
 * 3. Register custom instruction for betting
 * 4. Send XRPL payment to trigger bet
 * 5. Verify Yes/No tokens received
 * 
 * Usage:
 * MARKET_ID=0 IS_YES=true COLLATERAL_AMOUNT=10000000000000000000 LOTS=1 XRPL_SECRET=s... npx hardhat run scripts/smartAccounts/completeBetFlow.ts --network coston2
 */

import { web3 } from "hardhat";
import { Client, Wallet as XrplWallet } from "xrpl";
import { getAssetManagerFXRP } from "../utils/getters";
import { completeMarketsAddress } from "../completeMarkets/deploys";
import {
    getMasterController,
    getPersonalAccount,
    checkPersonalAccount,
    sendXrplMemoPayment,
    registerBettingInstruction,
    waitForReservationEvent,
    createMintingInstruction,
    getOperatorAddress,
} from "../utils/smartAccounts";
import { sleep } from "../utils/core";

// ABIs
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
    {
        constant: true,
        inputs: [
            { name: "account", type: "address" },
            { name: "marketId", type: "uint256" },
        ],
        name: "yesShares",
        outputs: [{ name: "", type: "uint256" }],
        type: "function",
    },
    {
        constant: true,
        inputs: [
            { name: "account", type: "address" },
            { name: "marketId", type: "uint256" },
        ],
        name: "noShares",
        outputs: [{ name: "", type: "uint256" }],
        type: "function",
    },
];

// Configuration
const CONFIG = {
    XRPL_RPC: "wss://s.altnet.rippletest.net:51233",
} as const;

// Environment variables
const MARKET_ID = parseInt(process.env.MARKET_ID || "0");
const IS_YES = process.env.IS_YES === "true" || process.env.IS_YES === "1";
const COLLATERAL_AMOUNT = BigInt(process.env.COLLATERAL_AMOUNT || "10000000000000000000"); // 10 FXRP in wei
const LOTS = parseInt(process.env.LOTS || "1"); // 1 lot = 10 FXRP
const XRPL_SECRET = process.env.XRPL_SECRET || "";

async function main() {
    console.log("\n=== Complete Smart Account Betting Flow ===\n");
    console.log(`Market ID: ${MARKET_ID}`);
    console.log(`Bet Type: ${IS_YES ? "Yes" : "No"}`);
    console.log(`Collateral: ${COLLATERAL_AMOUNT.toString()} FXRP (${LOTS} lot(s))\n`);

    if (!XRPL_SECRET) {
        throw new Error("XRPL_SECRET is required");
    }

    // Get XRPL wallet
    const xrplWallet = XrplWallet.fromSeed(XRPL_SECRET);
    console.log(`XRPL Address: ${xrplWallet.address}\n`);

    const xrplClient = new Client(CONFIG.XRPL_RPC, {
        connectionTimeout: 30000,
    });
    await xrplClient.connect();

    try {
        // Step 1: Get personal account
        const personalAccount = await getPersonalAccount(xrplWallet.address);
        console.log(`Personal Account: ${personalAccount}\n`);

        // Step 2: Check if personal account has enough FXRP
        const accountStatus = await checkPersonalAccount(xrplWallet.address, COLLATERAL_AMOUNT);
        console.log(`FXRP Balance: ${accountStatus.fxrpBalance.toString()}`);
        console.log(`Native Balance: ${accountStatus.nativeBalance.toString()}\n`);

        // Step 3: Mint FXRP if needed
        if (accountStatus.needsMint) {
            console.log("=== Step 1: Reserve Collateral ===\n");
            const { instructionMemo, agentVault, agentXrplAddress, operatorAddress } =
                await createMintingInstruction(LOTS);

            console.log(`Sending reservation instruction to operator: ${operatorAddress}`);
            const currentBlock = await web3.eth.getBlockNumber();
            await sendXrplMemoPayment(xrplWallet, operatorAddress, "1", instructionMemo);
            console.log("✅ Reservation instruction sent\n");

            // Wait for reservation event
            const assetManager = await getAssetManagerFXRP();
            const { valueUBA, paymentReference } = await waitForReservationEvent(
                assetManager,
                agentVault,
                currentBlock
            );
            const xrpAmount = Number(valueUBA) / 1_000_000;
            console.log(`✅ Reservation confirmed. Need to send ${xrpAmount} XRP\n`);

            console.log("=== Step 2: Send Mint Payment ===\n");
            const refClean = paymentReference.replace("0x", "").toUpperCase();
            await sendXrplMemoPayment(xrplWallet, agentXrplAddress, xrpAmount.toString(), refClean);
            console.log("✅ Mint payment sent\n");

            console.log("⏳ Waiting for FXRP minting (60s)...\n");
            await sleep(60000);

            // Check balance again
            const newStatus = await checkPersonalAccount(xrplWallet.address, COLLATERAL_AMOUNT);
            console.log(`New FXRP Balance: ${newStatus.fxrpBalance.toString()}\n`);
        } else {
            console.log("✅ Sufficient FXRP balance. Skipping minting.\n");
        }

        // Step 4: Register betting instruction
        console.log("=== Step 3: Register Betting Instruction ===\n");
        const { memo: bettingMemo, requiredGas } = await registerBettingInstruction(
            MARKET_ID,
            IS_YES,
            COLLATERAL_AMOUNT
        );
        console.log(`Betting instruction memo: ${bettingMemo}\n`);

        // Step 5: Fund gas if needed
        const finalStatus = await checkPersonalAccount(xrplWallet.address, COLLATERAL_AMOUNT);
        if (finalStatus.needsGas) {
            console.log("⚠️ Personal Account needs gas. Funding...\n");
            const accounts = await web3.eth.getAccounts();
            await web3.eth.sendTransaction({
                from: accounts[0],
                to: personalAccount,
                value: (requiredGas - finalStatus.nativeBalance + BigInt(1e17)).toString(),
            });
            console.log("✅ Gas funded\n");
        }

        // Step 6: Send XRPL payment to trigger bet
        console.log("=== Step 4: Send Betting Payment ===\n");
        const operatorAddress = await getOperatorAddress();
        const instructionFee = "1"; // 1 XRP for custom instruction
        await sendXrplMemoPayment(xrplWallet, operatorAddress, instructionFee, bettingMemo);
        console.log("✅ Betting payment sent\n");
        console.log(`Memo: ${bettingMemo}\n`);

        console.log("⏳ Waiting for bet execution (30s)...\n");
        await sleep(30000);

        // Step 7: Check Yes/No token balance
        console.log("=== Step 5: Check Bet Result ===\n");
        const completeMarkets = new web3.eth.Contract(COMPLETE_MARKETS_ABI, completeMarketsAddress);
        const yesShares = await completeMarkets.methods.yesShares(personalAccount, MARKET_ID).call();
        const noShares = await completeMarkets.methods.noShares(personalAccount, MARKET_ID).call();

        console.log(`Yes Shares: ${yesShares.toString()}`);
        console.log(`No Shares: ${noShares.toString()}\n`);

        const result = {
            success: false,
            yesShares: yesShares.toString(),
            noShares: noShares.toString(),
            memo: bettingMemo,
        };

        if (IS_YES && BigInt(yesShares) > 0n) {
            console.log("✅ Bet placed successfully! You received Yes tokens.\n");
            result.success = true;
        } else if (!IS_YES && BigInt(noShares) > 0n) {
            console.log("✅ Bet placed successfully! You received No tokens.\n");
            result.success = true;
        } else {
            console.log("⚠️ Bet may still be processing. Check shares again later.\n");
        }

        console.log("=== Flow Complete ===\n");
        
        // Output JSON for backend parsing
        console.log(JSON.stringify(result));
    } catch (error: any) {
        console.error("❌ Error:", error.message);
        throw error;
    } finally {
        await xrplClient.disconnect();
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });

