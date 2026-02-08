/**
 * Verify Step 2 Payment (Mint Payment)
 *
 * This script verifies:
 * 1. If the XRPL payment to agent was sent correctly
 * 2. If the payment reference memo is correct
 * 3. If FXRP is being minted to personal account
 *
 * Usage:
 * XRPL_ADDRESS=r... AGENT_ADDRESS=r... PAYMENT_REFERENCE=4642... npx hardhat run scripts/smartAccounts/verifyStep2Payment.ts --network coston2
 */

import { Client } from "xrpl";
import { web3 } from "hardhat";
import { getPersonalAccount, checkPersonalAccount } from "../utils/smartAccounts";
import { fxrpTokenAddress } from "../completeMarkets/deploys";

// Environment variables
const XRPL_ADDRESS = process.env.XRPL_ADDRESS || "";
const AGENT_ADDRESS = process.env.AGENT_ADDRESS || "";
const PAYMENT_REFERENCE = process.env.PAYMENT_REFERENCE || "";

async function main() {
    console.log("\n=== Verifying Step 2 Payment ===\n");
    console.log(`XRPL Address: ${XRPL_ADDRESS}`);
    console.log(`Agent Address: ${AGENT_ADDRESS}`);
    console.log(`Payment Reference: ${PAYMENT_REFERENCE}\n`);

    if (!XRPL_ADDRESS || !AGENT_ADDRESS || !PAYMENT_REFERENCE) {
        console.error("❌ Missing required parameters!");
        console.log(
            "Usage: XRPL_ADDRESS=r... AGENT_ADDRESS=r... PAYMENT_REFERENCE=4642... npx hardhat run scripts/smartAccounts/verifyStep2Payment.ts --network coston2"
        );
        process.exit(1);
    }

    try {
        // Check 1: Verify XRPL payment was sent
        console.log("🔍 Check 1: Verifying XRPL payment...");
        const client = new Client("wss://s.altnet.rippletest.net:51233");
        await client.connect();

        try {
            // Get account transactions
            const accountTx = await client.request({
                command: "account_tx",
                account: XRPL_ADDRESS,
                limit: 20,
            });

            console.log(`   Found ${accountTx.result.transactions.length} recent transactions`);

            // Look for payments to agent
            const payments = accountTx.result.transactions.filter((tx: any) => {
                const txJson = tx.tx || tx;
                return txJson.TransactionType === "Payment" && txJson.Destination === AGENT_ADDRESS;
            });

            console.log(`   Payments to agent ${AGENT_ADDRESS}: ${payments.length}`);

            if (payments.length > 0) {
                // Check the most recent payment
                const latestPayment = payments[0];
                const txJson = latestPayment.tx || latestPayment;
                const amount = typeof txJson.Amount === "string" ? txJson.Amount : txJson.Amount.value || txJson.Amount;

                console.log(`\n   ✅ Latest payment found:`);
                console.log(`      Hash: ${txJson.hash || latestPayment.hash}`);
                console.log(`      Date: ${new Date((txJson.date || 0) * 1000).toISOString()}`);
                console.log(`      Amount: ${amount} drops (${Number(amount) / 1_000_000} XRP)`);
                console.log(`      Destination: ${txJson.Destination}`);

                // Check memo
                if (txJson.Memos && txJson.Memos.length > 0) {
                    const memoData = txJson.Memos[0].Memo.MemoData;
                    console.log(`      Memo Data: ${memoData}`);

                    // Compare with expected payment reference
                    const memoUpper = memoData.toUpperCase();
                    const refUpper = PAYMENT_REFERENCE.toUpperCase();

                    if (memoUpper === refUpper) {
                        console.log(`      ✅ Memo matches payment reference!`);
                    } else {
                        console.log(`      ⚠️  Memo does NOT match payment reference!`);
                        console.log(`      Expected: ${refUpper}`);
                        console.log(`      Got:      ${memoUpper}`);
                    }
                } else {
                    console.log(`      ❌ NO MEMO FOUND! This is the problem.`);
                    console.log(`      The payment reference must be included in the memo field.`);
                }

                // Check amount (should be ~10 XRP)
                const amountXRP = Number(amount) / 1_000_000;
                if (amountXRP >= 9.5 && amountXRP <= 10.5) {
                    console.log(`      ✅ Amount is correct (~10 XRP)`);
                } else {
                    console.log(`      ⚠️  Amount is ${amountXRP} XRP (expected ~10 XRP)`);
                }
            } else {
                console.log(`   ❌ No payments to agent found!`);
                console.log(`   Make sure you sent the payment to: ${AGENT_ADDRESS}`);
            }

            await client.disconnect();
        } catch (error: any) {
            console.error(`   ❌ Error checking XRPL: ${error.message}`);
        }

        // Check 2: Check personal account FXRP balance
        console.log("\n🔍 Check 2: Checking personal account FXRP balance...");
        try {
            const personalAccount = await getPersonalAccount(XRPL_ADDRESS);
            console.log(`   Personal Account: ${personalAccount}`);

            const accountStatus = await checkPersonalAccount(XRPL_ADDRESS);
            const fxrpBalance = accountStatus.fxrpBalance;
            const fxrpBalanceFormatted = Number(fxrpBalance) / 1e18;

            console.log(`   FXRP Balance: ${fxrpBalance.toString()} wei (${fxrpBalanceFormatted} FXRP)`);

            if (fxrpBalance > 0n) {
                console.log(`   ✅ FXRP found in personal account!`);
                console.log(`   The minting process has completed.`);
            } else {
                console.log(`   ⏳ No FXRP yet. The minting process may still be in progress.`);
                console.log(`   This can take 1-5 minutes after the XRPL payment is sent.`);
            }
        } catch (error: any) {
            console.error(`   ❌ Error checking personal account: ${error.message}`);
        }

        // Check 3: Verify payment reference format
        console.log("\n🔍 Check 3: Verifying payment reference format...");
        console.log(`   Payment Reference: ${PAYMENT_REFERENCE}`);
        console.log(`   Length: ${PAYMENT_REFERENCE.length} characters`);
        console.log(`   Expected: 64 characters (bytes32)`);

        if (PAYMENT_REFERENCE.length === 64) {
            console.log(`   ✅ Length is correct`);
        } else {
            console.log(`   ❌ Length is wrong! Should be 64 characters.`);
        }

        const isHex = /^[0-9A-F]+$/.test(PAYMENT_REFERENCE.toUpperCase());
        if (isHex) {
            console.log(`   ✅ Format is valid hex`);
        } else {
            console.log(`   ❌ Format is not valid hex!`);
        }

        if (PAYMENT_REFERENCE.startsWith("46")) {
            console.log(`   ⚠️  Starts with '46' - this is unusual for payment references`);
            console.log(`   Payment references usually don't start with '46' (that's for reservation memos)`);
        }

        console.log("\n=== Verification Complete ===\n");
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
