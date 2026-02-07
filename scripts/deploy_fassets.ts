/**
 * Deploy Script for AMM Prediction Market System (Localhost Only)
 *
 * This script deploys the experimental AMM-based prediction market system
 * for local testing. It is NOT used for production Coston2 deployment.
 *
 * For production deployment, use: scripts/deploy_complete_markets.ts
 *
 * Usage:
 *   npx hardhat node
 *   npx hardhat run scripts/deploy_fassets.ts --network localhost
 */

import { ethers, run } from "hardhat";
import fs from "fs";

async function main() {
    const [deployer] = await ethers.getSigners();
    console.log("Deploying contracts with the account:", deployer.address);

    // FXRP token on Coston2 (get real address from Flare docs!)
    // Can be overridden via environment variable
    // For local testing, will deploy mock if needed
    let fxrpTokenAddress = process.env.FXRP_TOKEN_ADDRESS || "0x5905Dc2Bb8c8580b89635c2eC2C54A3C5A80B106";

    // Check if network is local or if we need a mock
    const network = await ethers.provider.getNetwork();
    if (network.chainId === 31337n) {
        console.log("Local network detected. Deploying Mock FXRP...");
        const MockERC20 = await ethers.getContractFactory("MockERC20");
        const mockToken = await MockERC20.deploy("Mock FXRP", "FXRP");
        await mockToken.waitForDeployment();
        fxrpTokenAddress = await mockToken.getAddress();
        console.log("Mock FXRP deployed to:", fxrpTokenAddress);
    }

    // 2. Deploy Mock FTSO (Oracle)
    const MockFTSO = await ethers.getContractFactory("MockFTSO");
    const mockFTSO = await MockFTSO.deploy();
    await mockFTSO.waitForDeployment();
    console.log("MockFTSO deployed to:", await mockFTSO.getAddress());

    // 3. Deploy Prediction Markets (BTC and ETH)
    const PredictionMarket = await ethers.getContractFactory("PredictionMarket");

    // Market 1: BTC > 100k, Expiration = Dec 31 2026?
    const expiration = Math.floor(Date.now() / 1000) + 3600 * 24 * 30; // 30 days
    const marketBTC = await PredictionMarket.deploy(
        fxrpTokenAddress,
        await mockFTSO.getAddress(),
        "BTC",
        10000000, // Target Price 100k (assuming 2 decimals from mock)
        expiration
    );
    await marketBTC.waitForDeployment();
    console.log("Market BTC deployed to:", await marketBTC.getAddress());

    // Market 2: ETH > 10k
    const marketETH = await PredictionMarket.deploy(
        fxrpTokenAddress,
        await mockFTSO.getAddress(),
        "ETH",
        1000000, // Target Price 10k
        expiration
    );
    await marketETH.waitForDeployment();
    console.log("Market ETH deployed to:", await marketETH.getAddress());

    // 4. Deploy FAsset Manager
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

    // 5. Deploy SimpleSwap (The Multiverse)
    // Use deployed markets if available, otherwise use env vars or deploy mocks
    let marketBTCAddress: string;
    let marketETHAddress: string;
    let simpleSwapAddress = "0x0000000000000000000000000000000000000000";

    // Check if markets were deployed above (from remote branch)
    if (typeof marketBTC !== "undefined" && marketBTC) {
        marketBTCAddress = await marketBTC.getAddress();
        marketETHAddress = await marketETH.getAddress();
    } else {
        // Use env vars or placeholders (from our branch)
        marketBTCAddress = process.env.MARKET_BTC_ADDRESS || "0x0000000000000000000000000000000000000000";
        marketETHAddress = process.env.MARKET_ETH_ADDRESS || "0x0000000000000000000000000000000000000000";
    }

    if (
        marketBTCAddress !== "0x0000000000000000000000000000000000000000" &&
        marketETHAddress !== "0x0000000000000000000000000000000000000000"
    ) {
        const SimpleSwap = await ethers.getContractFactory("SimpleSwap");
        try {
            const simpleSwap = await SimpleSwap.deploy(marketBTCAddress, marketETHAddress);
            await simpleSwap.waitForDeployment();
            simpleSwapAddress = await simpleSwap.getAddress();
            console.log("SimpleSwap deployed to:", simpleSwapAddress);

            // Wire up permissions if markets support it (from remote branch)
            try {
                const marketBTC_real = new ethers.Contract(
                    marketBTCAddress,
                    ["function setMultiverseSwap(address)"],
                    deployer
                );
                const marketETH_real = new ethers.Contract(
                    marketETHAddress,
                    ["function setMultiverseSwap(address)"],
                    deployer
                );
                await marketBTC_real.setMultiverseSwap(simpleSwapAddress);
                await marketETH_real.setMultiverseSwap(simpleSwapAddress);
                console.log("SimpleSwap authorized on both markets.");
            } catch (error: any) {
                console.log("Note: Markets may not support setMultiverseSwap:", error.message);
            }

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
    } else {
        console.warn(
            "WARNING: Skipping SimpleSwap deployment. Market addresses not available. Set MARKET_BTC_ADDRESS and MARKET_ETH_ADDRESS in .env"
        );
    }

    // Export deployed addresses (following project pattern)
    const deployFileContent =
        `export const fAssetManagerAddress = "${fAssetManagerAddress}";\n` +
        `export const simpleSwapAddress = "${simpleSwapAddress}";\n` +
        `export const fxrpTokenAddress = "${fxrpTokenAddress}";\n`;
    fs.writeFileSync(`scripts/fassets/deploys.ts`, deployFileContent);
    console.log("\n✅ Deployed addresses exported to scripts/fassets/deploys.ts");
    console.log("Deployment Complete! 🚀");
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
