import { ethers, run } from "hardhat";
import fs from "fs";

/**
 * Deploy Complete Markets contract to testnet
 * Usage: npx hardhat run scripts/deploy_complete_markets.ts --network coston2
 */
async function main() {
    const [deployer] = await ethers.getSigners();
    console.log("Deploying Complete Markets with account:", deployer.address);
    console.log("Account balance:", (await ethers.provider.getBalance(deployer.address)).toString());

    // FXRP token address on Coston2 (can be overridden via env)
    // Properly checksummed address
    const fxrpAddress = process.env.FXRP_TOKEN_ADDRESS || "0x5905Dc2Bb8c8580b89635c2eC2C54A3C5A80B106";
    // Convert to proper checksum if needed
    const fxrpAddressChecksummed = ethers.getAddress(fxrpAddress.toLowerCase());

    console.log("\n📦 Deploying CompleteMarkets contract...");
    console.log("   Collateral Token (FXRP):", fxrpAddressChecksummed);

    // Deploy CompleteMarkets
    const CompleteMarkets = await ethers.getContractFactory("CompleteMarkets");
    const completeMarkets = await CompleteMarkets.deploy(fxrpAddressChecksummed);
    await completeMarkets.waitForDeployment();

    const completeMarketsAddress = await completeMarkets.getAddress();
    console.log("\n✅ CompleteMarkets deployed to:", completeMarketsAddress);

    // Verify contract on explorer
    try {
        console.log("\n🔍 Verifying contract on explorer...");
        await run("verify:verify", {
            address: completeMarketsAddress,
            constructorArguments: [fxrpAddressChecksummed],
        });
        console.log("✅ Contract verified!");
    } catch (error: any) {
        console.log("⚠️  Verification failed (might already be verified):", error.message);
    }

    // Export deployed addresses
    const deployFileContent = `export const completeMarketsAddress = "${completeMarketsAddress}";\nexport const fxrpTokenAddress = "${fxrpAddressChecksummed}";\n`;
    fs.writeFileSync(`scripts/completeMarkets/deploys.ts`, deployFileContent);
    console.log("\n📝 Deployed addresses saved to scripts/completeMarkets/deploys.ts");

    console.log("\n🎉 Deployment complete!");
    console.log("\nNext steps:");
    console.log("1. Test creating a market:");
    console.log("   npx hardhat run scripts/completeMarkets/test_create_market.ts --network coston2");
    console.log("2. Test placing a bet:");
    console.log("   npx hardhat run scripts/completeMarkets/test_place_bet.ts --network coston2");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
