// install xrpl package:
// npm install xrpl
import { Client, Wallet, xrpToDrops, TxResponse, Payment } from "xrpl";

// yarn hardhat run scripts/fassets/xrpPayment.ts

// Updated with your reservation details from Step 1
const AGENT_ADDRESS = "r4uKJRy9mjxGHw1yzS1SrtaKCUwT66MCcP"; // Agent XRPL address
const AMOUNT_XRP = "10.025"; // Amount to send (10 XRP + 0.025 fee)
const PAYMENT_REFERENCE = "46425052664100010000000000000000000000000000000000000000018b8fe5"; // Payment reference (hex, no 0x) - matches reservation 25923557

async function send20XrpWithReference() {
    const client = new Client("wss://s.altnet.rippletest.net:51233", {
        connectionTimeout: 30000, // 30 seconds
    }); // Testnet
    await client.connect();

    // XRP Ledger Testnet seed (from your .env file)
    const xrplSecret = process.env.XRPL_SECRET;
    if (!xrplSecret) {
        throw new Error("XRPL_SECRET not found in .env file");
    }
    const wallet: Wallet = Wallet.fromSeed(xrplSecret);

    const payment: Payment = {
        TransactionType: "Payment",
        Account: wallet.address,
        Destination: AGENT_ADDRESS,
        Amount: xrpToDrops(AMOUNT_XRP),
        // Payment reference
        Memos: [
            {
                Memo: {
                    MemoData: PAYMENT_REFERENCE,
                },
            },
        ],
    };

    console.log(payment);

    const prepared = await client.autofill(payment);
    const signed = wallet.sign(prepared);
    const result: TxResponse = await client.submitAndWait(signed.tx_blob);

    console.log("Transaction hash:", signed.hash);
    console.log("Explorer: https://testnet.xrpl.org/transactions/" + signed.hash);
    console.log("Result:", result);

    await client.disconnect();
}

send20XrpWithReference().catch(console.error);
