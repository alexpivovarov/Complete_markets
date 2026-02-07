import { getAssetManagerFXRP } from "../utils/getters";
import { IAssetManagerInstance } from "../../typechain-types";

/**
 * Check the details of your XRP to FXRP conversion
 * Usage: npx hardhat run scripts/fassets/checkConversionDetails.ts --network coston2
 */
const RESERVATION_ID = 25915985; // Your latest reservation

async function main() {
    const assetManager: IAssetManagerInstance = await getAssetManagerFXRP();

    console.log("🔍 Checking XRP → FXRP Conversion Details\n");
    console.log(`Reservation ID: ${RESERVATION_ID}\n`);

    const reservationInfo = await assetManager.collateralReservationInfo(RESERVATION_ID);

    // XRP amounts (in UBA - Underlying Blockchain Amount, 1 XRP = 1,000,000 UBA)
    const valueUBA = BigInt(reservationInfo.valueUBA.toString());
    const feeUBA = BigInt(reservationInfo.mintingFeeUBA.toString());
    const totalUBA = valueUBA + feeUBA;

    const valueXRP = Number(valueUBA) / 1_000_000;
    const feeXRP = Number(feeUBA) / 1_000_000;
    const totalXRP = Number(totalUBA) / 1_000_000;

    console.log("📊 Conversion Breakdown:");
    console.log(`   XRP Sent: ${totalXRP} XRP`);
    console.log(`   ├─ Principal: ${valueXRP} XRP`);
    console.log(`   └─ Minting Fee: ${feeXRP} XRP`);
    console.log("");

    // Check FXRP balance
    const { ethers } = await import("hardhat");
    const [signer] = await ethers.getSigners();
    const fxrpAddress = await assetManager.fAsset();
    const fxrpToken = await ethers.getContractAt(
        ["function balanceOf(address account) view returns (uint256)", "function decimals() view returns (uint8)"],
        fxrpAddress
    );

    const balance = await fxrpToken.balanceOf(signer.address);
    const decimals = await fxrpToken.decimals();
    const balanceFormatted = ethers.formatUnits(balance, decimals);

    console.log("💰 FXRP Received:");
    console.log(`   Amount: ${balanceFormatted} FXRP`);
    console.log("");

    console.log("📈 Conversion Summary:");
    console.log(`   Input:  ${totalXRP} XRP (${valueXRP} XRP + ${feeXRP} XRP fee)`);
    console.log(`   Output: ${balanceFormatted} FXRP`);
    console.log("");

    if (Number(balanceFormatted) === valueXRP) {
        console.log("✅ Perfect 1:1 conversion!");
        console.log(`   You received ${valueXRP} FXRP for ${valueXRP} XRP`);
        console.log(`   The ${feeXRP} XRP was a minting fee (not converted)`);
    } else {
        console.log(`⚠️  Conversion ratio: ${Number(balanceFormatted) / valueXRP}:1`);
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
