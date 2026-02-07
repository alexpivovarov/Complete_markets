/**
 * Send XRPL payment to trigger FXRP minting via smart account
 * Usage: LOTS=1 npx hardhat run scripts/smartAccounts/sendMintingPayment.ts --network coston2
 * 
 * This completes the FULL 2-step minting flow:
 * 1. Send 1 XRP to operator with reservation instruction (triggers reservation)
 * 2. Wait for reservation event, then send actual XRP amount to agent
 */

import { web3 } from "hardhat";
import { Wallet as XrplWallet } from "xrpl";
import { createMintingInstruction, sendXrplMemoPayment, waitForReservationEvent } from "../utils/smartAccounts";
import { getAssetManagerFXRP } from "../utils/getters";

async function main() {
    const lots = parseInt(process.env.LOTS || "1");
    const xrplSecret = process.env.XRPL_SECRET;

    if (!xrplSecret) {
        throw new Error("XRPL_SECRET not set in .env file");
    }

    const xrplWallet = XrplWallet.fromSeed(xrplSecret);
    console.log(`XRPL Wallet: ${xrplWallet.address}`);
    console.log(`Lots to mint: ${lots} (${lots * 10} FXRP)`);

    // Create minting instruction and get agent info
    const { instructionMemo, agentVault, agentXrplAddress, operatorAddress } = await createMintingInstruction(lots);
    console.log(`Operator Address: ${operatorAddress}`);
    console.log(`Agent XRPL Address: ${agentXrplAddress}`);

    // Step 1: Send reservation trigger (1 XRP to operator)
    console.log("\n📝 Step 1: Sending reservation trigger...");
    const reservationTxHash = await sendXrplMemoPayment(xrplWallet, operatorAddress, "1", instructionMemo);
    console.log(`   Transaction hash: ${reservationTxHash}`);
    console.log(`   Explorer: https://testnet.xrpl.org/transactions/${reservationTxHash}`);

    // Step 2: Wait for reservation event
    const assetManager = await getAssetManagerFXRP();
    const currentBlock = await web3.eth.getBlockNumber();
    console.log(`\n⏳ Step 2: Waiting for reservation event...`);
    const { valueUBA, paymentReference } = await waitForReservationEvent(assetManager, agentVault, currentBlock);
    
    // Calculate XRP amount (UBA = micro XRP, 1 XRP = 1,000,000 UBA)
    const xrpAmount = Number(valueUBA) / 1_000_000;
    console.log(`\n✅ Reservation confirmed!`);
    console.log(`   Amount to send: ${xrpAmount} XRP`);

    // Step 3: Send actual XRP amount to agent with payment reference
    console.log(`\n💸 Step 3: Sending ${xrpAmount} XRP to agent...`);
    let paymentRef = paymentReference;
    if (paymentRef.startsWith("0x") || paymentRef.startsWith("0X")) {
        paymentRef = paymentRef.slice(2);
    }
    paymentRef = paymentRef.toUpperCase();
    
    const paymentTxHash = await sendXrplMemoPayment(xrplWallet, agentXrplAddress, xrpAmount.toString(), paymentRef);
    console.log(`   Transaction hash: ${paymentTxHash}`);
    console.log(`   Explorer: https://testnet.xrpl.org/transactions/${paymentTxHash}`);

    console.log("\n✅ Complete! Both payments sent.");
    console.log(`\n⏳ FXRP will be minted to your personal account (may take 3-5 minutes)`);
    console.log(`   Personal account is automatically created from your XRPL address: ${xrplWallet.address}`);
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });

