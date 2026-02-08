/**
 * Prepare Smart Account Betting Flow
 *
 * This script prepares the betting flow by:
 * 1. Checking if personal account has enough FXRP
 * 2. If not, provides minting instructions
 * 3. Registers betting instruction
 * 4. Returns payment details for user to send via Xaman
 *
 * Usage:
 * MARKET_ID=0 IS_YES=true COLLATERAL_AMOUNT=10000000000000000000 XRPL_ADDRESS=r... npx hardhat run scripts/smartAccounts/prepareBetFlow.ts --network coston2
 */

import { web3 } from "hardhat";
import { getAssetManagerFXRP } from "../utils/getters";
import { completeMarketsAddress, fxrpTokenAddress } from "../completeMarkets/deploys";
import {
    getMasterController,
    getPersonalAccount,
    checkPersonalAccount,
    registerBettingInstruction,
    createMintingInstruction,
    getOperatorAddress,
} from "../utils/smartAccounts";

// Environment variables
const MARKET_ID = parseInt(process.env.MARKET_ID || "0");
const IS_YES = process.env.IS_YES === "true" || process.env.IS_YES === "1";
const COLLATERAL_AMOUNT = BigInt(process.env.COLLATERAL_AMOUNT || "10000000000000000000"); // 10 FXRP in wei
const XRPL_ADDRESS = process.env.XRPL_ADDRESS || "";

async function main() {
    console.log("\n=== Preparing Smart Account Betting Flow ===\n");
    console.log(`Market ID: ${MARKET_ID}`);
    console.log(`Bet Type: ${IS_YES ? "Yes" : "No"}`);
    console.log(`Collateral: ${COLLATERAL_AMOUNT.toString()} FXRP`);
    console.log(`XRPL Address: ${XRPL_ADDRESS}\n`);

    if (!XRPL_ADDRESS) {
        throw new Error("XRPL_ADDRESS is required");
    }

    try {
        // Step 1: Get personal account
        const personalAccount = await getPersonalAccount(XRPL_ADDRESS);
        console.log(`Personal Account: ${personalAccount}\n`);

        // Step 2: Check if personal account has enough FXRP
        const accountStatus = await checkPersonalAccount(XRPL_ADDRESS, COLLATERAL_AMOUNT);
        console.log(`FXRP Balance: ${accountStatus.fxrpBalance.toString()}`);
        console.log(`Native Balance: ${accountStatus.nativeBalance.toString()}\n`);

        const needsMint = accountStatus.needsMint;
        const lots = Math.ceil(Number(COLLATERAL_AMOUNT) / 1e19); // Round up to nearest lot

        let reservationMemo: string | null = null;
        let reservationOperatorAddress: string | null = null;

        // Step 3: Prepare minting instructions if needed
        let agentVault: string | null = null;
        if (needsMint) {
            console.log("⚠️ Personal account needs FXRP. Preparing minting instructions...\n");
            const mintingInfo = await createMintingInstruction(lots);
            reservationMemo = mintingInfo.instructionMemo;
            reservationOperatorAddress = mintingInfo.operatorAddress;
            agentVault = mintingInfo.agentVault;
            console.log(`Reservation Memo: ${reservationMemo}`);
            console.log(`Reservation Operator: ${reservationOperatorAddress}`);
            console.log(`Agent Vault: ${agentVault}\n`);
        } else {
            console.log("✅ Sufficient FXRP balance. No minting needed.\n");
        }

        // Step 4: Register betting instruction
        console.log("=== Registering Betting Instruction ===\n");
        const { memo: bettingMemo, requiredGas } = await registerBettingInstruction(
            MARKET_ID,
            IS_YES,
            COLLATERAL_AMOUNT
        );
        console.log(`Betting instruction memo: ${bettingMemo}\n`);

        const operatorAddress = await getOperatorAddress();
        const instructionFee = "1"; // 1 XRP for custom instruction

        // Get current block number for waiting for reservation event
        const currentBlock = await web3.eth.getBlockNumber();

        // Output JSON for backend parsing
        const result = {
            needsMint,
            personalAccount,
            bettingMemo,
            operatorAddress,
            instructionFee,
            reservationMemo,
            reservationOperatorAddress,
            agentVault: agentVault || null,
            startBlock: currentBlock, // Block number to start watching for events
            requiredGas: requiredGas.toString(),
        };

        console.log("\n=== Preparation Complete ===\n");
        console.log(JSON.stringify(result));
    } catch (error: any) {
        console.error("❌ Error:", error.message);
        throw error;
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
