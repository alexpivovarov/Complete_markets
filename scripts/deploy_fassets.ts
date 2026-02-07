import { ethers } from "hardhat";

async function main() {
    const [deployer] = await ethers.getSigners();
    console.log("Deploying contracts with the account:", deployer.address);

    // 1. Deploy Mock Token (Collateral/FXRP) for testing if not on mainnet
    let fxrpTokenAddress = "0x5905Dc2Bb8c8580b89635c2eC2C54A3C5A80B106".toLowerCase();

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
    console.log("FAssetManager deployed to:", await fAssetManager.getAddress());

    // 5. Deploy SimpleSwap (The Multiverse)
    const SimpleSwap = await ethers.getContractFactory("SimpleSwap");
    const simpleSwap = await SimpleSwap.deploy(await marketBTC.getAddress(), await marketETH.getAddress());
    await simpleSwap.waitForDeployment();
    console.log("SimpleSwap deployed to:", await simpleSwap.getAddress());

    // 6. Wire up permissions (Allow Swap to call mint/burn on Markets)
    // Bypass potential wrapper issues by creating a fresh contract instance
    const marketBTC_real = new ethers.Contract(await marketBTC.getAddress(), marketBTC.interface, deployer);
    const marketETH_real = new ethers.Contract(await marketETH.getAddress(), marketETH.interface, deployer);

    await marketBTC_real.setMultiverseSwap(await simpleSwap.getAddress());
    await marketETH_real.setMultiverseSwap(await simpleSwap.getAddress());
    console.log("SimpleSwap authorized on both markets.");

    console.log("Deployment Complete! 🚀");
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
