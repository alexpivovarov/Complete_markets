/**
 * Wait for Reservation Event
 *
 * After user sends the 1 XRP reservation payment, this script waits for the
 * CollateralReserved event on Flare and returns the paymentReference needed for Step 2.
 *
 * Usage:
 * XRPL_ADDRESS=r... AGENT_VAULT=0x... START_BLOCK=12345 npx hardhat run scripts/smartAccounts/waitForReservation.ts --network coston2
 */

import { web3 } from "hardhat";
import { getAssetManagerFXRP } from "../utils/getters";
import { waitForReservationEvent } from "../utils/smartAccounts";

// Environment variables
const XRPL_ADDRESS = process.env.XRPL_ADDRESS || "";
const AGENT_VAULT = process.env.AGENT_VAULT || "";
const START_BLOCK = parseInt(process.env.START_BLOCK || "0");

async function main() {
    console.log("\n=== Waiting for Reservation Event ===\n");
    console.log(`XRPL Address: ${XRPL_ADDRESS}`);
    console.log(`Agent Vault: ${AGENT_VAULT}`);
    console.log(`Start Block: ${START_BLOCK}\n`);

    if (!XRPL_ADDRESS) {
        throw new Error("XRPL_ADDRESS is required");
    }
    if (!AGENT_VAULT) {
        throw new Error("AGENT_VAULT is required");
    }
    if (START_BLOCK === 0) {
        throw new Error("START_BLOCK is required");
    }

    try {
        const assetManager = await getAssetManagerFXRP();

        // Wait for the CollateralReserved event
        console.log("⏳ Waiting for CollateralReserved event...");
        const { valueUBA, paymentReference } = await waitForReservationEvent(
            assetManager,
            AGENT_VAULT,
            START_BLOCK,
            XRPL_ADDRESS
        );

        const xrpAmount = Number(valueUBA) / 1_000_000; // Convert from drops to XRP

        // Get agent info to get the agent's XRPL address
        const agentInfo = await assetManager.getAgentInfo(AGENT_VAULT);
        const agentXrplAddress = agentInfo.underlyingAddressString;

        const result = {
            success: true,
            reservationConfirmed: true,
            paymentReference: paymentReference.replace("0x", "").toUpperCase(), // Remove 0x and uppercase
            agentXrplAddress,
            amountXRP: xrpAmount.toString(),
            valueUBA: valueUBA.toString(),
            message: `Reservation confirmed! Send ${xrpAmount} XRP to ${agentXrplAddress} with memo: ${paymentReference.replace("0x", "").toUpperCase()}`,
        };

        console.log("\n=== Reservation Confirmed ===\n");
        console.log(JSON.stringify(result));
    } catch (error: any) {
        console.error("❌ Error:", error.message);
        const result = {
            success: false,
            reservationConfirmed: false,
            error: error.message,
            message: "Reservation event not found. Make sure you sent the 1 XRP payment with the correct memo.",
        };
        console.log("\n=== Reservation Status ===\n");
        console.log(JSON.stringify(result));
        throw error;
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
