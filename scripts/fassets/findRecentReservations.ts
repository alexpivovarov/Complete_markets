import { getAssetManagerFXRP } from "../utils/getters";
import { IAssetManagerInstance } from "../../typechain-types";
import { ethers } from "hardhat";

/**
 * Find recent reservations for your address
 * Usage: npx hardhat run scripts/fassets/findRecentReservations.ts --network coston2
 */
async function main() {
    const assetManager: IAssetManagerInstance = await getAssetManagerFXRP();
    const [signer] = await ethers.getSigners();
    const yourAddress = signer.address;

    console.log(`🔍 Finding recent reservations for: ${yourAddress}\n`);

    // Try to find reservations by checking recent IDs
    // Note: This is a brute force approach - in production, use events
    const recentIds = [];
    const maxCheck = 100; // Check last 100 reservation IDs

    // Get a starting point (you might need to adjust this)
    // We'll check backwards from a high number
    const startId = 26000000; // Adjust based on current network state

    console.log(`Checking reservation IDs around ${startId}...\n`);

    for (let i = 0; i < maxCheck; i++) {
        const checkId = startId - i;
        try {
            const reservationInfo = await assetManager.collateralReservationInfo(checkId);

            // Check if this reservation belongs to you
            if (reservationInfo.minter.toLowerCase() === yourAddress.toLowerCase()) {
                recentIds.push({
                    id: checkId,
                    status: reservationInfo.status.toString(),
                    paymentAddress: reservationInfo.paymentAddress,
                    paymentReference: reservationInfo.paymentReference,
                    valueUBA: reservationInfo.valueUBA.toString(),
                });
            }
        } catch {
            // Reservation doesn't exist, continue
        }
    }

    if (recentIds.length === 0) {
        console.log("❌ No recent reservations found for your address.");
        console.log("\n💡 You may need to:");
        console.log("   1. Check browser console for the reservation ID");
        console.log("   2. Check backend logs");
        console.log("   3. Start a new minting flow");
    } else {
        console.log(`✅ Found ${recentIds.length} reservation(s):\n`);
        recentIds.forEach((res, idx) => {
            console.log(`Reservation #${idx + 1}:`);
            console.log(`   ID: ${res.id}`);
            console.log(`   Status: ${res.status} ${res.status === "0" ? "(ACTIVE)" : "(expired/used)"}`);
            console.log(`   Payment Address: ${res.paymentAddress}`);
            console.log(`   Payment Reference: ${res.paymentReference}`);
            console.log(`   Value: ${ethers.formatEther(res.valueUBA)} XRP`);
            console.log("");
        });
    }
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
