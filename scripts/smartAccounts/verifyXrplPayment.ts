/**
 * Verify XRPL Payment
 *
 * Checks if an XRPL payment was sent correctly for smart account operations.
 *
 * Usage:
 * XRPL_TX_HASH=... npx hardhat run scripts/smartAccounts/verifyXrplPayment.ts --network coston2
 */

import { Client } from "xrpl";
import { getMasterController } from "../utils/smartAccounts";

const XRPL_TX_HASH = process.env.XRPL_TX_HASH || "";

async function main() {
    console.log("\n=== Verifying XRPL Payment ===\n");

    if (!XRPL_TX_HASH) {
        throw new Error("XRPL_TX_HASH is required");
    }

    console.log(`Transaction Hash: ${XRPL_TX_HASH}\n`);

    try {
        // Get operator address from Master Controller
        const masterController = getMasterController();
        const operatorAddress = await masterController.methods.xrplProviderWallet().call();
        console.log(`Expected Operator Address: ${operatorAddress}\n`);

        // Connect to XRPL testnet
        const client = new Client("wss://s.altnet.rippletest.net:51233");
        await client.connect();

        try {
            // Get transaction details
            const tx = await client.request({
                command: "tx",
                transaction: XRPL_TX_HASH,
            });

            // Transaction data is in tx_json
            const txJson = tx.result.tx_json || tx.result;

            console.log("=== Transaction Details ===\n");
            console.log(`Transaction type: ${txJson?.TransactionType || "N/A"}`);
            console.log(`Status: ${tx.result.meta?.TransactionResult || "Unknown"}`);

            // Get fields from tx_json
            const account = txJson?.Account;
            const destination = txJson?.Destination;
            const amount = txJson?.Amount;

            console.log(`From: ${account || "N/A"}`);
            console.log(`To: ${destination || "N/A"}`);

            if (amount) {
                // Amount can be string (drops) or object with value
                let amountDrops: string;
                if (typeof amount === "string") {
                    amountDrops = amount;
                } else if (amount.value) {
                    amountDrops = amount.value;
                } else {
                    amountDrops = String(amount);
                }
                const amountXRP = Number(amountDrops) / 1_000_000;
                console.log(`Amount: ${amountDrops} drops (${amountXRP} XRP)`);
            } else {
                console.log(`Amount: N/A`);
                console.log("Debug - amount field:", JSON.stringify(amount));
            }

            if (tx.result.date) {
                try {
                    const date = new Date((tx.result.date + 946684800) * 1000);
                    console.log(`Date: ${date.toISOString()}`);
                } catch {
                    console.log(`Date: N/A`);
                }
            }
            console.log("");

            // Check destination
            console.log("=== Destination Check ===\n");
            const txDestination = txJson?.Destination;
            if (txDestination === operatorAddress) {
                console.log("✅ Payment sent to correct operator address\n");
            } else if (txDestination) {
                console.log("❌ ERROR: Payment sent to WRONG address!");
                console.log(`   Expected: ${operatorAddress}`);
                console.log(`   Got: ${txDestination}\n`);
            } else {
                console.log("⚠️  Could not determine destination from transaction\n");
            }

            // Check memo
            console.log("=== Memo Check ===\n");
            const memos = txJson?.Memos || tx.result.Memos;
            console.log("Debug - memos:", JSON.stringify(memos));
            if (memos && memos.length > 0) {
                // Try different memo structures
                const memo = memos[0];
                const memoData = memo.Memo?.MemoData || memo.memo?.memoData || memo.MemoData || memo.memoData;
                console.log(`Memo Data: ${memoData}`);
                console.log(`Memo Length: ${memoData.length} characters\n`);

                // Check memo format
                if (memoData.startsWith("46")) {
                    console.log("✅ Memo starts with '46' (reservation instruction)\n");
                } else if (memoData.startsWith("99")) {
                    console.log("✅ Memo starts with '99' (custom instruction)\n");
                } else {
                    console.log("❌ ERROR: Memo doesn't start with '46' or '99'!");
                    console.log(`   Expected: '46...' for reservation or '99...' for custom instruction`);
                    console.log(`   Got: '${memoData.substring(0, 2)}...'\n`);
                }

                // Check memo length
                if (memoData.length === 62) {
                    console.log("✅ Memo length is correct (62 characters)\n");
                } else {
                    console.log(`❌ ERROR: Memo length is incorrect!`);
                    console.log(`   Expected: 62 characters`);
                    console.log(`   Got: ${memoData.length} characters\n`);
                }

                // Decode memo if it's a reservation instruction
                if (memoData.startsWith("46")) {
                    console.log("=== Reservation Memo Decode ===\n");
                    console.log("Memo format: '46' + 60-char instruction hash");
                    console.log(`Instruction hash: ${memoData.substring(2)}\n`);
                }
            } else {
                console.log("❌ ERROR: No memo found in transaction!");
                console.log("   The payment MUST include a memo for smart account operations\n");
            }

            // Check amount
            console.log("=== Amount Check ===\n");
            const txAmount = txJson?.Amount;
            if (txAmount) {
                const amountDrops = typeof txAmount === "string" ? txAmount : txAmount.value || txAmount;
                const amountXRP = Number(amountDrops) / 1_000_000;
                if (amountXRP === 1) {
                    console.log("✅ Payment amount is correct (1 XRP)\n");
                } else {
                    console.log(`⚠️  Payment amount is ${amountXRP} XRP`);
                    console.log("   Expected: 1 XRP for reservation instruction\n");
                }
            } else {
                console.log("⚠️  Could not determine amount from transaction\n");
            }

            // Summary
            console.log("=== Summary ===\n");
            const issues: string[] = [];
            const successes: string[] = [];

            // Reuse txDestination from above
            if (txDestination === operatorAddress) {
                successes.push("Payment sent to correct operator address");
            } else if (txDestination) {
                issues.push(`Payment sent to wrong address (expected ${operatorAddress}, got ${txDestination})`);
            } else {
                issues.push("Could not determine payment destination");
            }

            const summaryMemos = txJson?.Memos || tx.result.Memos;
            if (summaryMemos && summaryMemos.length > 0) {
                const memoData = summaryMemos[0].Memo?.MemoData || summaryMemos[0].memo?.memoData;
                if (memoData.startsWith("46") || memoData.startsWith("99")) {
                    successes.push("Memo format prefix is correct");
                } else {
                    issues.push("Memo doesn't start with '46' or '99'");
                }
                if (memoData.length === 62) {
                    successes.push("Memo length is correct");
                } else {
                    issues.push(`Memo length is ${memoData.length}, expected 62`);
                }
            } else {
                issues.push("No memo found in transaction");
            }

            const summaryAmount = txJson?.Amount;
            if (summaryAmount) {
                const amountDrops =
                    typeof summaryAmount === "string" ? summaryAmount : summaryAmount.value || summaryAmount;
                const amountXRP = Number(amountDrops) / 1_000_000;
                if (amountXRP === 1) {
                    successes.push("Payment amount is correct (1 XRP)");
                } else {
                    issues.push(`Payment amount is ${amountXRP} XRP, expected 1 XRP`);
                }
            } else {
                issues.push("Could not determine payment amount");
            }

            console.log("✅ Successes:");
            successes.forEach((s) => console.log(`   - ${s}`));
            console.log("");

            if (issues.length > 0) {
                console.log("❌ Issues found:");
                issues.forEach((i) => console.log(`   - ${i}`));
                console.log("");
                console.log("💡 These issues prevent the smart account from processing the payment.");
            } else {
                console.log("✅ All checks passed! The payment looks correct.");
                console.log("   If Step 1 still doesn't progress, the operator may not have processed it yet.");
                console.log("   Wait 1-5 minutes and check again.\n");
            }
        } finally {
            await client.disconnect();
        }
    } catch (error: any) {
        console.error("❌ Error:", error.message);
        if (error.message.includes("txnNotFound")) {
            console.log("\n💡 Transaction not found. Make sure:");
            console.log("   1. The transaction hash is correct");
            console.log("   2. You're using XRPL TESTNET");
            console.log("   3. The transaction has been confirmed");
        }
        throw error;
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
