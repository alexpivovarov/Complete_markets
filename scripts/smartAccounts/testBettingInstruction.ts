/**
 * Test Betting Instruction Execution
 *
 * This script simulates the custom instruction execution to identify why it's failing.
 * It checks:
 * 1. If the personal account has enough FXRP
 * 2. If the approval would work
 * 3. If the placeBet call would succeed
 *
 * Usage:
 * XRPL_ADDRESS=r... MARKET_ID=0 IS_YES=true COLLATERAL_AMOUNT=10000000000000000000 npx hardhat run scripts/smartAccounts/testBettingInstruction.ts --network coston2
 */

import { web3 } from "hardhat";
import { getPersonalAccount, checkPersonalAccount } from "../utils/smartAccounts";
import { completeMarketsAddress, fxrpTokenAddress } from "../completeMarkets/deploys";

// ABIs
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
        inputs: [
            { name: "_owner", type: "address" },
            { name: "_spender", type: "address" },
        ],
        name: "allowance",
        outputs: [{ name: "", type: "uint256" }],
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
        constant: true,
        inputs: [{ name: "marketId", type: "uint256" }],
        name: "markets",
        outputs: [
            { name: "marketId", type: "uint256" },
            { name: "description", type: "string" },
            { name: "feedId", type: "bytes21" },
            { name: "targetPrice", type: "uint256" },
            { name: "resolutionTime", type: "uint256" },
            { name: "isResolved", type: "bool" },
            { name: "outcome", type: "bool" },
            { name: "totalYesCollateral", type: "uint256" },
            { name: "totalNoCollateral", type: "uint256" },
            { name: "creator", type: "address" },
        ],
        type: "function",
    },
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

// Environment variables
const XRPL_ADDRESS = process.env.XRPL_ADDRESS || "";
const MARKET_ID = parseInt(process.env.MARKET_ID || "0");
const IS_YES = process.env.IS_YES === "true" || process.env.IS_YES === "1";
const COLLATERAL_AMOUNT = BigInt(process.env.COLLATERAL_AMOUNT || "10000000000000000000"); // 10 FXRP in wei

async function main() {
    console.log("\n=== Testing Betting Instruction Execution ===\n");
    console.log(`XRPL Address: ${XRPL_ADDRESS}`);
    console.log(`Market ID: ${MARKET_ID}`);
    console.log(`Bet Type: ${IS_YES ? "Yes" : "No"}`);
    console.log(`Collateral Amount: ${COLLATERAL_AMOUNT.toString()} wei (${Number(COLLATERAL_AMOUNT) / 1e18} FXRP)\n`);

    if (!XRPL_ADDRESS) {
        throw new Error("XRPL_ADDRESS is required");
    }

    try {
        // Step 1: Get personal account
        const personalAccount = await getPersonalAccount(XRPL_ADDRESS);
        console.log(`Personal Account: ${personalAccount}\n`);

        // Step 2: Check FXRP balance
        const accountStatus = await checkPersonalAccount(XRPL_ADDRESS, COLLATERAL_AMOUNT);
        console.log(
            `FXRP Balance: ${accountStatus.fxrpBalance.toString()} wei (${Number(accountStatus.fxrpBalance) / 1e18} FXRP)`
        );
        console.log(
            `Native Balance: ${accountStatus.nativeBalance.toString()} wei (${Number(accountStatus.nativeBalance) / 1e18} C2FLR)\n`
        );

        if (accountStatus.fxrpBalance < COLLATERAL_AMOUNT) {
            console.log("❌ ERROR: Personal account doesn't have enough FXRP!");
            console.log(`   Required: ${COLLATERAL_AMOUNT.toString()} wei`);
            console.log(`   Available: ${accountStatus.fxrpBalance.toString()} wei`);
            console.log(`   Missing: ${(COLLATERAL_AMOUNT - accountStatus.fxrpBalance).toString()} wei\n`);
        } else {
            console.log("✅ Personal account has sufficient FXRP\n");
        }

        // Step 3: Check current allowance
        const fxrp = new web3.eth.Contract(IERC20_ABI, fxrpTokenAddress);
        const currentAllowance = await fxrp.methods.allowance(personalAccount, completeMarketsAddress).call();
        console.log(`Current Allowance: ${currentAllowance.toString()} wei (${Number(currentAllowance) / 1e18} FXRP)`);

        if (BigInt(currentAllowance) < COLLATERAL_AMOUNT) {
            console.log("⚠️  WARNING: Current allowance is insufficient");
            console.log(`   Required: ${COLLATERAL_AMOUNT.toString()} wei`);
            console.log(`   Current: ${currentAllowance.toString()} wei`);
            console.log(`   The approve() call in the instruction should fix this\n`);
        } else {
            console.log("✅ Current allowance is sufficient\n");
        }

        // Step 4: Check market status
        const completeMarkets = new web3.eth.Contract(COMPLETE_MARKETS_ABI, completeMarketsAddress);
        const market = await completeMarkets.methods.markets(MARKET_ID).call();

        console.log("Market Status:");
        console.log(`   Market ID: ${market.marketId}`);
        console.log(`   Description: ${market.description}`);
        console.log(`   Is Resolved: ${market.isResolved}`);
        console.log(`   Resolution Time: ${new Date(Number(market.resolutionTime) * 1000).toISOString()}`);
        console.log(`   Current Time: ${new Date(Date.now()).toISOString()}`);
        console.log(`   Block Timestamp: ${(await web3.eth.getBlock(await web3.eth.getBlockNumber())).timestamp}\n`);

        if (market.marketId !== MARKET_ID.toString()) {
            console.log("❌ ERROR: Market does not exist!\n");
        } else if (market.isResolved) {
            console.log("❌ ERROR: Market is already resolved!\n");
        } else if (
            Number(market.resolutionTime) <= (await web3.eth.getBlock(await web3.eth.getBlockNumber())).timestamp
        ) {
            console.log("❌ ERROR: Market resolution time has passed!\n");
        } else {
            console.log("✅ Market is valid and can accept bets\n");
        }

        // Step 5: Simulate the approve call
        console.log("=== Simulating Approve Call ===");
        const approveCallData = fxrp.methods.approve(completeMarketsAddress, COLLATERAL_AMOUNT.toString()).encodeABI();
        console.log(`Approve Call Data: ${approveCallData}`);
        console.log(`Target: ${fxrpTokenAddress}`);
        console.log(`Spender: ${completeMarketsAddress}`);
        console.log(`Amount: ${COLLATERAL_AMOUNT.toString()} wei\n`);

        // Step 6: Simulate the placeBet call
        console.log("=== Simulating PlaceBet Call ===");
        const placeBetCallData = completeMarkets.methods
            .placeBet(MARKET_ID, IS_YES, COLLATERAL_AMOUNT.toString())
            .encodeABI();
        console.log(`PlaceBet Call Data: ${placeBetCallData}`);
        console.log(`Target: ${completeMarketsAddress}`);
        console.log(`Market ID: ${MARKET_ID}`);
        console.log(`Is Yes: ${IS_YES}`);
        console.log(`Collateral Amount: ${COLLATERAL_AMOUNT.toString()} wei\n`);

        // Step 7: Try to call placeBet (simulate - this will fail if conditions aren't met)
        console.log("=== Testing placeBet Call (simulation) ===");
        try {
            // Use call() to simulate without sending a transaction
            await completeMarkets.methods
                .placeBet(MARKET_ID, IS_YES, COLLATERAL_AMOUNT.toString())
                .call({ from: personalAccount });
            console.log("✅ placeBet call simulation succeeded\n");
        } catch (error: any) {
            console.log("❌ placeBet call simulation failed:");
            console.log(`   Error: ${error.message}\n`);

            // Try to decode the revert reason
            if (error.data) {
                console.log(`   Error Data: ${error.data}`);
            }
        }

        // Summary
        console.log("=== Summary ===");
        const issues: string[] = [];

        if (accountStatus.fxrpBalance < COLLATERAL_AMOUNT) {
            issues.push("Insufficient FXRP balance in personal account");
        }
        if (market.marketId !== MARKET_ID.toString()) {
            issues.push("Market does not exist");
        }
        if (market.isResolved) {
            issues.push("Market is already resolved");
        }
        if (Number(market.resolutionTime) <= (await web3.eth.getBlock(await web3.eth.getBlockNumber())).timestamp) {
            issues.push("Market resolution time has passed");
        }

        if (issues.length === 0) {
            console.log("✅ All checks passed! The instruction should execute successfully.");
            console.log("   If it still fails, the issue might be:");
            console.log("   - Gas estimation problem");
            console.log("   - Instruction encoding mismatch");
            console.log("   - Timing issue (market expires between registration and execution)");
        } else {
            console.log("❌ Issues found that would prevent execution:");
            issues.forEach((issue, i) => console.log(`   ${i + 1}. ${issue}`));
        }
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
