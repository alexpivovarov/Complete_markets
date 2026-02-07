import { ethers } from "hardhat";
import { completeMarketsAddress } from "./deploys";

/**
 * Test: Create a prediction market on testnet
 * Usage: npx hardhat run scripts/completeMarkets/test_create_market.ts --network coston2
 */
async function main() {
    const [signer] = await ethers.getSigners();
    console.log("Testing with account:", signer.address);

    // Get contract instance
    const CompleteMarkets = await ethers.getContractFactory("CompleteMarkets");
    const completeMarkets = CompleteMarkets.attach(completeMarketsAddress);

    // Market parameters
    const description = "Will XRP price be > $0.60 in 24 hours?";
    const feedId = "0x015852505f55534400000000000000000000000000"; // XRP/USD feed
    const targetPrice = ethers.parseEther("0.60"); // $0.60 in 18 decimals
    const resolutionTime = Math.floor(Date.now() / 1000) + 86400; // 24 hours from now

    console.log("\n📊 Creating market:");
    console.log("   Description:", description);
    console.log("   Feed ID:", feedId);
    console.log("   Target Price: $0.60");
    console.log("   Resolution Time:", new Date(resolutionTime * 1000).toISOString());

    // Create market
    console.log("\n⏳ Creating market transaction...");
    const tx = await completeMarkets.createMarket(description, feedId, targetPrice, resolutionTime);
    console.log("   Transaction hash:", tx.hash);

    const receipt = await tx.wait();
    console.log("   ✅ Transaction confirmed in block:", receipt?.blockNumber);

    // Get market ID from event
    const marketCreatedEvent = receipt?.logs.find(
        (log: any) => log.topics[0] === ethers.id("MarketCreated(uint256,address,string,bytes21,uint256,uint256)")
    );

    if (marketCreatedEvent) {
        const decoded = completeMarkets.interface.parseLog(marketCreatedEvent);
        const marketId = decoded?.args[0];
        console.log("\n🎉 Market created successfully!");
        console.log("   Market ID:", marketId.toString());

        // Get market details
        const market = await completeMarkets.markets(marketId);
        const tokens = await completeMarkets.marketTokens(marketId);

        console.log("\n📋 Market Details:");
        console.log("   Creator:", market.creator);
        console.log("   Yes Token:", tokens.yesToken);
        console.log("   No Token:", tokens.noToken);
        console.log("   Resolution Time:", new Date(Number(market.resolutionTime) * 1000).toISOString());
        console.log("   Is Resolved:", market.isResolved);

        console.log("\n✅ Test complete! Market is ready for betting.");
    } else {
        console.log("⚠️  Could not find MarketCreated event");
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
