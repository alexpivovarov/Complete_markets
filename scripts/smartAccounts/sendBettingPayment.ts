/**
 * Send XRPL payment to trigger betting via smart account
 * Usage: MEMO=99... XRPL_ADDRESS=r... npx hardhat run scripts/smartAccounts/sendBettingPayment.ts --network coston2
 */

import { Wallet as XrplWallet } from "xrpl";
import { getOperatorAddress, sendXrplMemoPayment } from "../utils/smartAccounts";

async function main() {
    const memo = process.env.MEMO;
    const xrplAddress = process.env.XRPL_ADDRESS;
    const xrplSecret = process.env.XRPL_SECRET;

    if (!memo || !xrplAddress) {
        throw new Error("MEMO and XRPL_ADDRESS are required");
    }

    if (!xrplSecret) {
        throw new Error("XRPL_SECRET not set in .env file");
    }

    const xrplWallet = XrplWallet.fromSeed(xrplSecret);
    console.log(`XRPL Wallet: ${xrplWallet.address}`);
    console.log(`Memo: ${memo}`);

    // Get operator address
    const operatorAddress = await getOperatorAddress();
    console.log(`Operator Address: ${operatorAddress}`);

    // Send XRPL payment with instruction memo
    console.log("\n💸 Sending XRPL payment to trigger betting...");
    const txHash = await sendXrplMemoPayment(xrplWallet, operatorAddress, "0.1", memo);

    console.log("\n✅ XRPL payment sent!");
    console.log(`   Transaction hash: ${txHash}`);
    console.log(`   Explorer: https://testnet.xrpl.org/transactions/${txHash}`);
    console.log("\n⏳ Betting will be processed via smart account (may take a few minutes)");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });

