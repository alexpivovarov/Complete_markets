import { getAssetManagerFXRP } from "../utils/getters";
import { IAssetManagerInstance } from "../../typechain-types";

/**
 * Check if a collateral reservation is still valid
 * Usage: npx hardhat run scripts/fassets/checkReservation.ts --network coston2
 */
const RESERVATION_ID = 25921405;

async function main() {
    const assetManager: IAssetManagerInstance = await getAssetManagerFXRP();

    console.log(`🔍 Checking reservation ${RESERVATION_ID}...\n`);

    try {
        const reservationInfo = await assetManager.collateralReservationInfo(RESERVATION_ID);
        console.log("✅ Reservation found!");
        console.log("\n📋 Reservation Details:");
        console.log("   Reservation ID:", reservationInfo.collateralReservationId.toString());
        console.log("   Agent Vault:", reservationInfo.agentVault);
        console.log("   Minter:", reservationInfo.minter);
        console.log("   Payment Address:", reservationInfo.paymentAddress);
        console.log("   Payment Reference:", reservationInfo.paymentReference);
        console.log("   Value UBA:", reservationInfo.valueUBA.toString());
        console.log("   Status:", reservationInfo.status.toString());
        console.log("   First Underlying Block:", reservationInfo.firstUnderlyingBlock.toString());
        console.log("   Last Underlying Block:", reservationInfo.lastUnderlyingBlock.toString());
        console.log("   Last Underlying Timestamp:", reservationInfo.lastUnderlyingTimestamp.toString());

        // Check if reservation is still valid
        // Status 0 = ACTIVE, other values might mean expired/used
        if (reservationInfo.status.toString() === "0") {
            console.log("\n✅ Reservation is ACTIVE (status 0)");
        } else {
            console.log(`\n⚠️  Reservation status is ${reservationInfo.status.toString()} (not 0 = ACTIVE)`);
            console.log("   This reservation may be expired or already used.");
        }

        // Check if minter matches your address
        const { ethers } = await import("hardhat");
        const [signer] = await ethers.getSigners();
        const yourAddress = signer.address;
        console.log("\n🔐 Address Check:");
        console.log("   Your address:", yourAddress);
        console.log("   Reservation minter:", reservationInfo.minter);
        if (reservationInfo.minter.toLowerCase() === yourAddress.toLowerCase()) {
            console.log("   ✅ Minter matches your address");
        } else {
            console.log("   ❌ Minter does NOT match your address!");
            console.log("   This reservation belongs to a different address.");
        }
    } catch (error: any) {
        console.error("❌ Error checking reservation:");
        console.error("   ", error.message);
        if (error.message.includes("revert") || error.message.includes("not found")) {
            console.log("\n💡 Reservation may not exist or may have expired.");
        }
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
