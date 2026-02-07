import { ethers, run } from "hardhat";
import fs from "fs";

async function main() {
    const [deployer] = await ethers.getSigners();
    console.log("Deploying contracts with the account:", deployer.address);

    // FXRP token on Coston2 (get real address from Flare docs!)
    // Can be overridden via environment variable
    const fxrpTokenAddress = process.env.FXRP_TOKEN_ADDRESS || "0x5905Dc2Bb8c8580b89635c2eC2C54A3C5A80B106";

    // Deploy FAsset Manager
    const FAssetManager = await ethers.getContractFactory("FAssetManager");
    const fAssetManager = await FAssetManager.deploy(fxrpTokenAddress);
    await fAssetManager.waitForDeployment();
    const fAssetManagerAddress = await fAssetManager.getAddress();
    console.log("FAssetManager deployed to:", fAssetManagerAddress);

    // Verify contract
    try {
        await run("verify:verify", {
            address: fAssetManagerAddress,
            constructorArguments: [fxrpTokenAddress],
        });
        console.log("FAssetManager verified on explorer");
    } catch (error: any) {
        console.log("Verification failed (might already be verified):", error.message);
    }

    // Get addresses of Person B's markets
    // These should be set in .env or passed as arguments.
    // For the script, we'll check env vars or use placeholders if not set.
    const marketBTCAddress = process.env.MARKET_BTC_ADDRESS || "0x0000000000000000000000000000000000000000";
    const marketETHAddress = process.env.MARKET_ETH_ADDRESS || "0x0000000000000000000000000000000000000000";

    console.log("Using Market BTC:", marketBTCAddress);
    console.log("Using Market ETH:", marketETHAddress);

    if (
        marketBTCAddress === "0x0000000000000000000000000000000000000000" ||
        marketETHAddress === "0x0000000000000000000000000000000000000000"
    ) {
        console.warn(
            "WARNING: Deploying SimpleSwap with zero version addresses for markets. Update these before real use!"
        );
    }

    // Deploy SimpleSwap (the multiverse!)
    const SimpleSwap = await ethers.getContractFactory("SimpleSwap");
    // Note: This deployment might fail if the market contracts don't exist yet or don't return the same collateral token
    // because of the constructor check.
    // Ideally, we would deploy mocks for testing if real markets aren't available.
    let simpleSwapAddress = "0x0000000000000000000000000000000000000000";
    try {
        const simpleSwap = await SimpleSwap.deploy(marketBTCAddress, marketETHAddress);
        await simpleSwap.waitForDeployment();
        simpleSwapAddress = await simpleSwap.getAddress();
        console.log("SimpleSwap deployed to:", simpleSwapAddress);

        // Verify contract
        try {
            await run("verify:verify", {
                address: simpleSwapAddress,
                constructorArguments: [marketBTCAddress, marketETHAddress],
            });
            console.log("SimpleSwap verified on explorer");
        } catch (error: any) {
            console.log("Verification failed (might already be verified):", error.message);
        }
    } catch (error: any) {
        console.error(
            "Failed to deploy SimpleSwap. Likely due to invalid market addresses or mismatched collateral.",
            error.message
        );
    }

    // Export deployed addresses (following project pattern)
    const deployFileContent =
        `export const fAssetManagerAddress = "${fAssetManagerAddress}";\n` +
        `export const simpleSwapAddress = "${simpleSwapAddress}";\n` +
        `export const fxrpTokenAddress = "${fxrpTokenAddress}";\n`;
    fs.writeFileSync(`scripts/fassets/deploys.ts`, deployFileContent);
    console.log("\n✅ Deployed addresses exported to scripts/fassets/deploys.ts");
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
