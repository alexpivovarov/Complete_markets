/**
 * Diagnose Reservation Issues
 *
 * This script helps diagnose why Step 1 isn't progressing to Step 2.
 * It checks:
 * 1. Recent CollateralReserved events
 * 2. XRPL payment status
 * 3. Agent vault status
 * 4. Block ranges
 *
 * Usage:
 * XRPL_ADDRESS=r... AGENT_VAULT=0x... START_BLOCK=12345 npx hardhat run scripts/smartAccounts/diagnoseReservation.ts --network coston2
 */

import { web3 } from "hardhat";
import { getAssetManagerFXRP } from "../utils/getters";
import { getMasterController } from "../utils/smartAccounts";
import { Client } from "xrpl";

// Environment variables
const XRPL_ADDRESS = process.env.XRPL_ADDRESS || "";
const AGENT_VAULT = process.env.AGENT_VAULT || "";
const START_BLOCK = parseInt(process.env.START_BLOCK || "0");

async function main() {
    console.log("\n=== Diagnosing Reservation Issues ===\n");
    console.log(`XRPL Address: ${XRPL_ADDRESS}`);
    console.log(`Agent Vault: ${AGENT_VAULT}`);
    console.log(`Start Block: ${START_BLOCK}\n`);

    if (!XRPL_ADDRESS || !AGENT_VAULT || START_BLOCK === 0) {
        console.error("❌ Missing required parameters!");
        console.log(
            "Usage: XRPL_ADDRESS=r... AGENT_VAULT=0x... START_BLOCK=12345 npx hardhat run scripts/smartAccounts/diagnoseReservation.ts --network coston2"
        );
        process.exit(1);
    }

    try {
        const assetManager = await getAssetManagerFXRP();
        const currentBlock = await web3.eth.getBlockNumber();
        const latestBlock = currentBlock;

        console.log(`📊 Current Block: ${currentBlock}`);
        console.log(`📊 Start Block: ${START_BLOCK}`);
        console.log(`📊 Blocks to Check: ${latestBlock - START_BLOCK}\n`);

        // Check 1: Look for ALL CollateralReserved events (no filters first)
        console.log("🔍 Check 1: Looking for ALL CollateralReserved events (no filters)...");
        const recentFrom = Math.max(START_BLOCK, latestBlock - 1000); // Widen range
        const recentTo = latestBlock;

        try {
            // First, scan without any filters to see if events exist at all
            const allEvents = await assetManager.getPastEvents("CollateralReserved", {
                fromBlock: recentFrom,
                toBlock: recentTo,
            });

            console.log(
                `   Found ${allEvents.length} total CollateralReserved events in blocks ${recentFrom}-${recentTo}`
            );

            if (allEvents.length === 0) {
                console.log(`\n   ⚠️  NO events found at all! This means either:`);
                console.log(`      1. Wrong AssetManager address / wrong network`);
                console.log(`      2. Operator is not processing payments`);
                console.log(`      3. Events are in a different block range`);
            } else {
                console.log(`\n   ✅ Events exist! Showing recent ones:`);
                allEvents.slice(-10).forEach((evt: any, idx: number) => {
                    console.log(`   ${idx + 1}. Block ${evt.blockNumber}:`);
                    console.log(`      Agent: ${evt.returnValues.agentVault}`);
                    console.log(`      Minter: ${evt.returnValues.minter || "N/A"}`);
                    console.log(`      Payment Ref: ${evt.returnValues.paymentReference}`);
                });
            }

            // Filter by agent vault
            const agentEvents = allEvents.filter(
                (evt: any) => evt.returnValues.agentVault?.toLowerCase() === AGENT_VAULT.toLowerCase()
            );
            console.log(`\n   Events for agent ${AGENT_VAULT}: ${agentEvents.length}`);

            // Also try filtering by minter (personal account) if we can get it
            try {
                const { getPersonalAccount } = await import("../utils/smartAccounts");
                const personalAccount = await getPersonalAccount(XRPL_ADDRESS);
                if (personalAccount !== "0x0000000000000000000000000000000000000000") {
                    const minterEvents = allEvents.filter(
                        (evt: any) => evt.returnValues.minter?.toLowerCase() === personalAccount.toLowerCase()
                    );
                    console.log(`   Events for minter (personal account ${personalAccount}): ${minterEvents.length}`);
                    if (minterEvents.length > 0) {
                        console.log(`\n   ✅ Found events for your personal account!`);
                        minterEvents.forEach((evt: any, idx: number) => {
                            console.log(
                                `     ${idx + 1}. Block ${evt.blockNumber}, Payment Ref: ${evt.returnValues.paymentReference}`
                            );
                        });
                    }
                }
            } catch (err) {
                // Ignore if we can't get personal account
            }

            if (agentEvents.length > 0) {
                const latestEvent = agentEvents[agentEvents.length - 1];
                console.log(`\n   ✅ Latest event for this agent:`);
                console.log(`      Block: ${latestEvent.blockNumber}`);
                console.log(`      Payment Ref: ${latestEvent.returnValues.paymentReference}`);
                console.log(`      Value UBA: ${latestEvent.returnValues.valueUBA}`);
            } else {
                console.log(`\n   ⚠️  No events found for agent ${AGENT_VAULT}`);
                console.log(`   This could mean:`);
                console.log(`   1. The reservation hasn't been processed yet`);
                console.log(`   2. The agent vault address is incorrect`);
                console.log(`   3. The payment wasn't sent correctly`);
            }
        } catch (error: any) {
            console.error(`   ❌ Error checking events: ${error.message}`);
        }

        // Check 2: Check agent info
        console.log("\n🔍 Check 2: Checking agent info...");
        try {
            const agentInfo = await assetManager.getAgentInfo(AGENT_VAULT);
            console.log(`   Agent XRPL Address: ${agentInfo.underlyingAddressString}`);
            console.log(`   Free Collateral Lots: ${agentInfo.freeCollateralLots.toString()}`);
            console.log(`   Fee BIPS: ${agentInfo.feeBIPS.toString()}`);
        } catch (error: any) {
            console.error(`   ❌ Error getting agent info: ${error.message}`);
            console.log(`   ⚠️  Agent vault might be invalid!`);
        }

        // Check 3: Check XRPL payment (if XRPL client is available)
        console.log("\n🔍 Check 3: Checking XRPL payment status...");
        try {
            // Get operator address from Master Controller
            const masterController = getMasterController();
            const operatorAddress = await masterController.methods.xrplProviderWallet().call();
            console.log(`   Operator Address: ${operatorAddress}\n`);

            const client = new Client("wss://s.altnet.rippletest.net:51233");
            await client.connect();

            // Get account transactions
            const accountTx = await client.request({
                command: "account_tx",
                account: XRPL_ADDRESS,
                limit: 10,
            });

            console.log(`   Found ${accountTx.result.transactions.length} recent transactions`);

            // Look for payments to operator
            const payments = accountTx.result.transactions.filter((tx: any) => {
                const txJson = tx.tx || tx;
                return (
                    txJson.TransactionType === "Payment" &&
                    txJson.Destination === operatorAddress &&
                    txJson.Amount === "1000000" // 1 XRP in drops
                );
            });

            console.log(`   Payments to operator (1 XRP): ${payments.length}`);

            if (payments.length > 0) {
                const latestPayment = payments[0];
                const txJson = latestPayment.tx || latestPayment;
                console.log(`\n   ✅ Latest payment:`);
                console.log(`      Hash: ${txJson.hash || latestPayment.hash}`);
                console.log(`      Date: ${new Date((txJson.date || 0) * 1000).toISOString()}`);
                console.log(`      Memos: ${txJson.Memos ? JSON.stringify(txJson.Memos) : "None"}`);

                if (txJson.Memos && txJson.Memos.length > 0) {
                    const memoData = txJson.Memos[0].Memo.MemoData;
                    console.log(`      Memo Data: ${memoData}`);

                    // CRITICAL: Check if memo is ASCII-encoded (3436) vs raw hex (46)
                    if (memoData && memoData.startsWith("3436")) {
                        console.log(`      ❌ CRITICAL: Memo is ASCII-encoded, not raw hex bytes!`);
                        console.log(`         The memo was sent as TEXT ('46') instead of HEX BYTES (0x46)`);
                        console.log(`         ASCII '4' = 0x34, ASCII '6' = 0x36, so '46' becomes '3436'`);
                        console.log(`         The operator will IGNORE this payment!`);
                    } else if (memoData && memoData.startsWith("46")) {
                        console.log(`      ✅ Memo starts with '46' (raw hex bytes - CORRECT)`);
                    } else {
                        console.log(`      ⚠️  Memo doesn't start with '46'`);
                        console.log(`         First 4 chars: ${memoData?.substring(0, 4)}`);
                    }
                } else {
                    console.log(`      ⚠️  No memo found! This is likely the problem.`);
                }
            } else {
                console.log(`   ⚠️  No payments to operator found`);
                console.log(`   Make sure you sent 1 XRP to ${operatorAddress} with the memo`);
            }

            await client.disconnect();
        } catch (error: any) {
            console.error(`   ❌ Error checking XRPL: ${error.message}`);
        }

        // Check 4: Scan blocks from startBlock
        console.log("\n🔍 Check 4: Scanning blocks from startBlock...");
        const scanFrom = START_BLOCK;
        const scanTo = Math.min(START_BLOCK + 200, latestBlock); // Scan up to 200 blocks ahead

        try {
            const scannedEvents = await assetManager.getPastEvents("CollateralReserved", {
                fromBlock: scanFrom,
                toBlock: scanTo,
                filter: { agentVault: AGENT_VAULT },
            });

            console.log(`   Scanned blocks ${scanFrom}-${scanTo}`);
            console.log(`   Found ${scannedEvents.length} events for this agent`);

            if (scannedEvents.length === 0) {
                console.log(`\n   ⚠️  No events found in scanned range`);
                console.log(`   Recommendations:`);
                console.log(`   1. Wait a bit longer (reservation takes ~30 seconds)`);
                console.log(`   2. Verify the XRPL payment was sent with correct memo`);
                console.log(`   3. Check if the agent vault is correct`);
                console.log(`   4. Try increasing the block range`);
            }
        } catch (error: any) {
            console.error(`   ❌ Error scanning blocks: ${error.message}`);
        }

        console.log("\n=== Diagnosis Complete ===\n");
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
