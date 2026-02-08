/**
 * Verify XRPL Payment - Returns structured status
 *
 * Usage:
 * XRPL_TX_HASH=... npx hardhat run scripts/smartAccounts/verifyXrplPayment.ts --network coston2
 */

import { Client } from "xrpl";
import { getMasterController } from "../utils/smartAccounts";

const XRPL_TX_HASH = process.env.XRPL_TX_HASH || "";

async function main() {
    if (!XRPL_TX_HASH) {
        throw new Error("XRPL_TX_HASH is required");
    }

    try {
        const masterController = getMasterController();
        const operatorAddress = await masterController.methods.xrplProviderWallet().call();

        const client = new Client("wss://s.altnet.rippletest.net:51233");
        await client.connect();

        try {
            const tx = await client.request({
                command: "tx",
                transaction: XRPL_TX_HASH,
            });

            const txJson = tx.result.tx_json || tx.result;
            const destination = txJson?.Destination || "";
            const amount = txJson?.Amount || "";

            // Extract amount in XRP
            let amountXRP = 0;
            if (amount) {
                const amountDrops = typeof amount === "string" ? amount : amount.value || amount;
                amountXRP = Number(amountDrops) / 1_000_000;
            }

            // Extract memo
            const memos = txJson?.Memos || tx.result.Memos;
            let memoData = "";
            let memoStatus = "BAD_MEMO_MISSING";
            let memoDataPrefix = "";

            if (memos && memos.length > 0) {
                memoData =
                    memos[0].Memo?.MemoData || memos[0].memo?.memoData || memos[0].MemoData || memos[0].memoData || "";
                memoDataPrefix = memoData.substring(0, 4);

                if (memoData.startsWith("3436")) {
                    memoStatus = "BAD_MEMO_ASCII";
                } else if (memoData.startsWith("46")) {
                    memoStatus = "OK";
                } else {
                    memoStatus = "BAD_MEMO_FORMAT";
                }
            }

            const result = {
                xrplValidated: tx.result.meta?.TransactionResult === "tesSUCCESS",
                destination,
                amount: amountXRP.toString(),
                memoDataPrefix,
                memoStatus,
                operatorAddress,
            };

            console.log(JSON.stringify(result));
        } finally {
            await client.disconnect();
        }
    } catch (error: any) {
        const errorResult = {
            xrplValidated: false,
            destination: "",
            amount: "0",
            memoDataPrefix: "",
            memoStatus: "ERROR",
            error: error.message,
        };
        console.log(JSON.stringify(errorResult));
        throw error;
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
