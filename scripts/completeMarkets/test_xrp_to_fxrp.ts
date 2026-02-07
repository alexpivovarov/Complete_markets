import { getAssetManagerFXRP } from "../utils/getters";
import { ethers } from "hardhat";

/**
 * Test: Convert XRP → FXRP using the real FAssets system
 * This is Feature #1 of Complete Markets!
 *
 * Usage: npx hardhat run scripts/completeMarkets/test_xrp_to_fxrp.ts --network coston2
 *
 * Prerequisites:
 * - XRP on XRPL testnet (you have 100 XRP)
 * - C2FLR for gas (you have 100 C2FLR)
 * - XRPL_SECRET in .env file
 */
async function main() {
    const [signer] = await ethers.getSigners();
    console.log("Testing XRP → FXRP conversion");
    console.log("Account:", signer.address);
    console.log("");

    // Step 1: Reserve Collateral
    console.log("📋 Step 1: Reserving Collateral on XRPL");
    console.log("   This reserves collateral with an FAsset agent");
    console.log("   Run: npx hardhat run scripts/fassets/reserveCollateral.ts --network coston2");
    console.log("");

    // Step 2: Send XRP Payment
    console.log("💸 Step 2: Send XRP Payment to Agent");
    console.log("   You need to send XRP from your XRPL wallet to the agent");
    console.log("   Use the payment reference from Step 1");
    console.log("   Run: npx hardhat run scripts/fassets/xrpPayment.ts");
    console.log("   Or use Xaman wallet to send XRP manually");
    console.log("");

    // Step 3: Execute Minting
    console.log("⚙️  Step 3: Execute Minting (Get FXRP)");
    console.log("   This uses FDC proof to mint FXRP on Flare");
    console.log("   Run: npx hardhat run scripts/fassets/executeMinting.ts --network coston2");
    console.log("");

    console.log("=".repeat(60));
    console.log("📝 Quick Reference:");
    console.log("=".repeat(60));
    console.log("");
    console.log("1. Reserve collateral:");
    console.log("   npx hardhat run scripts/fassets/reserveCollateral.ts --network coston2");
    console.log("");
    console.log("2. Send XRP (update xrpPayment.ts with your payment reference):");
    console.log("   npx hardhat run scripts/fassets/xrpPayment.ts");
    console.log("");
    console.log("3. Execute minting (update with your reservation ID and round ID):");
    console.log("   npx hardhat run scripts/fassets/executeMinting.ts --network coston2");
    console.log("");
    console.log("4. Check your FXRP balance:");
    console.log("   npx hardhat run scripts/fassets/getFXRP.ts --network coston2");
    console.log("");

    // Get FXRP address for reference
    const assetManager = await getAssetManagerFXRP();
    const fxrpAddress = await assetManager.fAsset();
    console.log("📍 FXRP Token Address:", fxrpAddress);
    console.log("");
    console.log("✅ After completing these steps, you'll have FXRP to use for betting!");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
