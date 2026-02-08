import { ethers } from "hardhat";
import { completeMarketsAddress } from "./deploys";

/**
 * Create Bitcoin 120k price prediction market
 * Usage: npx hardhat run scripts/completeMarkets/createBitcoin120kMarket.ts --network coston2
 */
async function main() {
    const [signer] = await ethers.getSigners();
    console.log("Creating market with account:", signer.address);

    // Get contract instance
    const CompleteMarkets = await ethers.getContractFactory("CompleteMarkets");
    const completeMarkets = CompleteMarkets.attach(completeMarketsAddress);

    // Market parameters for Bitcoin 120k
    const description = "Will Bitcoin price reach $120,000?";
    const feedId = "0x014254432f55534400000000000000000000000000"; // BTC/USD feed
    const targetPrice = ethers.parseEther("120000"); // $120,000 in 18 decimals
    const resolutionTime = Math.floor(Date.now() / 1000) + 7 * 86400; // 7 days from now

    console.log("\n📊 Creating Bitcoin 120k Market:");
    console.log("   Description:", description);
    console.log("   Feed ID:", feedId);
    console.log("   Target Price: $120,000");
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

        console.log("\n✅ Market is ready for betting!");
        console.log("\n💡 To bet via smart account:");
        console.log(
            `   MARKET_ID=${marketId.toString()} IS_YES=true COLLATERAL_AMOUNT=10000000000000000000 LOTS=1 XRPL_SECRET=your_secret npx hardhat run scripts/smartAccounts/betViaSmartAccount.ts --network coston2`
        );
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
