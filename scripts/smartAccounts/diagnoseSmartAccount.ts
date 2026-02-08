/**
 * Comprehensive Smart Account Diagnosis
 *
 * This script diagnoses why Step 1 (1 XRP payment) doesn't trigger Step 2.
 * It checks:
 * 1. Personal account creation and linking
 * 2. XRPL payment verification
 * 3. Operator address correctness
 * 4. Memo format validation
 * 5. Recent events on Flare
 * 6. Payment processing status
 *
 * Usage:
 * XRPL_ADDRESS=r... XRPL_TX_HASH=... npx hardhat run scripts/smartAccounts/diagnoseSmartAccount.ts --network coston2
 */

import { web3 } from "hardhat";
import { getPersonalAccount, getMasterController, checkPersonalAccount } from "../utils/smartAccounts";
import { getAssetManagerFXRP } from "../utils/getters";
import { fxrpTokenAddress } from "../completeMarkets/deploys";
import { Client } from "xrpl";

// Environment variables
const XRPL_ADDRESS = process.env.XRPL_ADDRESS || "";
const XRPL_TX_HASH = process.env.XRPL_TX_HASH || ""; // Optional: XRPL transaction hash to verify

async function main() {
    console.log("\n=== Smart Account Diagnosis ===\n");

    if (!XRPL_ADDRESS) {
        throw new Error("XRPL_ADDRESS is required");
    }

    console.log(`XRPL Address: ${XRPL_ADDRESS}`);
    if (XRPL_TX_HASH) {
        console.log(`XRPL Transaction Hash: ${XRPL_TX_HASH}`);
    }
    console.log("");

    try {
        // Step 1: Check Master Controller and Operator
        console.log("=== Step 1: Master Controller & Operator ===\n");
        const masterController = getMasterController();
        const operatorAddress = await masterController.methods.xrplProviderWallet().call();
        console.log(`Master Controller: ${masterController.options.address}`);
        console.log(`Operator XRPL Address: ${operatorAddress}\n`);

        if (!operatorAddress || operatorAddress === "0x0000000000000000000000000000000000000000") {
            console.log("❌ ERROR: Operator address is invalid!\n");
        } else {
            console.log("✅ Operator address is valid\n");
        }

        // Step 2: Check Personal Account
        console.log("=== Step 2: Personal Account ===\n");
        const personalAccount = await getPersonalAccount(XRPL_ADDRESS);
        console.log(`Personal Account: ${personalAccount}\n`);

        if (personalAccount === "0x0000000000000000000000000000000000000000") {
            console.log("⚠️  Personal account not yet created");
            console.log("   It will be created automatically on first transaction\n");
        } else {
            console.log("✅ Personal account exists\n");

            // Check reverse lookup
            const reverseXrpl = await masterController.methods.personalAccountToXrpl(personalAccount).call();
            if (reverseXrpl.toLowerCase() === XRPL_ADDRESS.toLowerCase()) {
                console.log("✅ Personal account correctly linked to XRPL address\n");
            } else {
                console.log(`❌ WARNING: Reverse lookup mismatch!`);
                console.log(`   Expected: ${XRPL_ADDRESS}`);
                console.log(`   Got: ${reverseXrpl}\n`);
            }

            // Check balances
            const accountStatus = await checkPersonalAccount(XRPL_ADDRESS);
            console.log(
                `FXRP Balance: ${accountStatus.fxrpBalance.toString()} wei (${Number(accountStatus.fxrpBalance) / 1e18} FXRP)`
            );
            console.log(
                `Native Balance: ${accountStatus.nativeBalance.toString()} wei (${Number(accountStatus.nativeBalance) / 1e18} C2FLR)\n`
            );

            if (BigInt(accountStatus.nativeBalance) > 0n) {
                console.log("✅ Personal account has received native tokens\n");
            } else {
                console.log("⚠️  Personal account has no native tokens (needs C2FLR for gas)\n");
            }

            if (BigInt(accountStatus.fxrpBalance) > 0n) {
                console.log("✅ Personal account has received FXRP\n");
            } else {
                console.log("⚠️  Personal account has no FXRP\n");
            }
        }

        // Step 3: Verify XRPL Payment (if transaction hash provided)
        if (XRPL_TX_HASH) {
            console.log("=== Step 3: XRPL Payment Verification ===\n");
            try {
                const client = new Client("wss://s.altnet.rippletest.net:51233");
                await client.connect();

                const tx = await client.request({
                    command: "tx",
                    transaction: XRPL_TX_HASH,
                });

                console.log(`Transaction Status: ${tx.result.meta?.TransactionResult || "Unknown"}`);
                console.log(`Destination: ${tx.result.Destination}`);
                console.log(`Amount: ${tx.result.Amount} drops (${Number(tx.result.Amount) / 1_000_000} XRP)`);

                if (tx.result.Memos && tx.result.Memos.length > 0) {
                    const memoData = tx.result.Memos[0].Memo.MemoData;
                    console.log(`Memo Data: ${memoData}`);
                    console.log(`Memo Length: ${memoData.length} characters\n`);

                    // Check if destination matches operator
                    if (tx.result.Destination === operatorAddress) {
                        console.log("✅ Payment sent to correct operator address\n");
                    } else {
                        console.log(`❌ ERROR: Payment sent to wrong address!`);
                        console.log(`   Expected: ${operatorAddress}`);
                        console.log(`   Got: ${tx.result.Destination}\n`);
                    }

                    // Check memo format
                    if (memoData.startsWith("46")) {
                        console.log("✅ Memo starts with '46' (reservation instruction)\n");
                    } else if (memoData.startsWith("99")) {
                        console.log("✅ Memo starts with '99' (custom instruction)\n");
                    } else {
                        console.log(`⚠️  WARNING: Memo doesn't start with '46' or '99'`);
                        console.log(`   Expected format: '46...' for reservation or '99...' for custom instruction\n`);
                    }

                    // Check memo length (should be 62 chars for reservation: 2 prefix + 60 hash)
                    if (memoData.length === 62) {
                        console.log("✅ Memo length is correct (62 characters)\n");
                    } else {
                        console.log(`⚠️  WARNING: Memo length is ${memoData.length}, expected 62\n`);
                    }
                } else {
                    console.log("❌ ERROR: No memo found in transaction!\n");
                }

                await client.disconnect();
            } catch (error: any) {
                console.log(`⚠️  Could not verify XRPL transaction: ${error.message}\n`);
            }
        } else {
            console.log("=== Step 3: XRPL Payment Verification ===\n");
            console.log("⚠️  No XRPL transaction hash provided. Skipping payment verification.\n");
            console.log("   To verify payment, provide XRPL_TX_HASH environment variable\n");
        }

        // Step 4: Check Recent Events
        console.log("=== Step 4: Recent Events on Flare ===\n");
        try {
            const assetManager = await getAssetManagerFXRP();
            const currentBlock = await web3.eth.getBlockNumber();
            const MAX_BLOCK_RANGE = 25; // RPC limit is usually 30, use 25 to be safe
            const blocksToCheck = 500; // Check last 500 blocks
            const startBlock = Math.max(0, currentBlock - blocksToCheck);

            console.log(`Scanning blocks ${startBlock} to ${currentBlock} for CollateralReserved events...`);
            console.log(`Using block range of ${MAX_BLOCK_RANGE} blocks per request\n`);

            // Get all agents to check events for any agent
            const agents = await assetManager.getAvailableAgentsDetailedList(0, 20);
            console.log(`Found ${agents._agents.length} agent(s)\n`);

            // Check for CollateralReserved events in smaller chunks
            let allEvents: any[] = [];
            let scanFrom = startBlock;
            let scanCount = 0;

            while (scanFrom <= currentBlock && scanCount < 50) {
                // Limit to 50 requests max
                const scanTo = Math.min(scanFrom + MAX_BLOCK_RANGE, currentBlock);
                try {
                    const events = await assetManager.getPastEvents("CollateralReserved", {
                        fromBlock: scanFrom,
                        toBlock: scanTo,
                    });
                    allEvents = allEvents.concat(events);
                    scanFrom = scanTo + 1;
                    scanCount++;
                } catch (error: any) {
                    console.log(`   Warning: Could not scan blocks ${scanFrom}-${scanTo}: ${error.message}`);
                    scanFrom = scanTo + 1;
                    scanCount++;
                }
            }

            console.log(`Scanned ${scanCount} block ranges`);
            console.log(`Found ${allEvents.length} CollateralReserved event(s) in last ${blocksToCheck} blocks\n`);

            if (allEvents.length > 0) {
                console.log("Recent CollateralReserved events:");
                // Sort by block number (newest first)
                allEvents.sort((a, b) => b.blockNumber - a.blockNumber);
                allEvents.slice(0, 10).forEach((event, i) => {
                    console.log(`  ${i + 1}. Block: ${event.blockNumber}`);
                    console.log(`     Agent: ${event.returnValues.agentVault}`);
                    console.log(`     Payment Ref: ${event.returnValues.paymentReference}`);
                    console.log(
                        `     Value: ${event.returnValues.valueUBA} UBA (${Number(event.returnValues.valueUBA) / 1_000_000} XRP)\n`
                    );
                });
            } else {
                console.log("⚠️  No CollateralReserved events found in recent blocks");
                console.log("   This could mean:");
                console.log("   1. The operator hasn't processed your payment yet");
                console.log("   2. The payment wasn't sent correctly");
                console.log("   3. The memo format was wrong");
                console.log("   4. The payment was sent more than ~500 blocks ago\n");
            }
        } catch (error: any) {
            console.log(`⚠️  Could not check events: ${error.message}\n`);
        }

        // Step 5: Check if payment should have been processed
        console.log("=== Step 5: Payment Processing Analysis ===\n");
        console.log("Common issues that prevent Step 1 from progressing:\n");
        console.log("1. ❌ Payment not sent to operator address");
        console.log("   → Verify XRPL payment destination matches operator");
        console.log("   → Operator: " + (await masterController.methods.xrplProviderWallet().call()) + "\n");

        console.log("2. ❌ Memo format incorrect");
        console.log("   → Reservation memo should start with '46' and be 62 chars");
        console.log("   → Custom instruction memo should start with '99' and be 62 chars\n");

        console.log("3. ❌ Operator hasn't processed payment yet");
        console.log("   → Operator processes payments periodically (can take 1-5 minutes)");
        console.log("   → Check recent CollateralReserved events above\n");

        console.log("4. ❌ Personal account not created");
        console.log("   → Personal account is created on first transaction");
        console.log("   → If it doesn't exist, the first payment should create it\n");

        console.log("5. ❌ Wrong XRPL network");
        console.log("   → Make sure you're using XRPL TESTNET");
        console.log("   → Operator address should be on testnet\n");

        // Summary
        console.log("=== Summary ===\n");
        const issues: string[] = [];
        const successes: string[] = [];

        const operator = await masterController.methods.xrplProviderWallet().call();
        if (!operator || operator === "0x0000000000000000000000000000000000000000") {
            issues.push("Operator address is invalid");
        } else {
            successes.push("Operator address is valid");
        }

        const personalAcc = await getPersonalAccount(XRPL_ADDRESS);
        if (personalAcc === "0x0000000000000000000000000000000000000000") {
            issues.push("Personal account not yet created (will be created on first transaction)");
        } else {
            successes.push("Personal account exists");
            const status = await checkPersonalAccount(XRPL_ADDRESS);
            if (BigInt(status.nativeBalance) === 0n) {
                issues.push("Personal account has no native tokens (C2FLR)");
            } else {
                successes.push(`Personal account has ${Number(status.nativeBalance) / 1e18} C2FLR`);
            }
        }

        console.log("✅ Successes:");
        successes.forEach((s) => console.log(`   - ${s}`));
        console.log("");

        if (issues.length > 0) {
            console.log("⚠️  Issues:");
            issues.forEach((i) => console.log(`   - ${i}`));
        } else {
            console.log("✅ No critical issues found!");
            console.log("   If Step 1 still doesn't progress, check:");
            console.log("   - XRPL payment was actually sent");
            console.log("   - Payment destination matches operator");
            console.log("   - Memo format is correct");
            console.log("   - Wait a few minutes for operator to process");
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
