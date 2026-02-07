import { ethers } from "hardhat";
import { completeMarketsAddress } from "./deploys";

/**
 * Test: Resolve a market using FTSO price feed
 * Usage: npx hardhat run scripts/completeMarkets/test_resolve_market.ts --network coston2
 *
 * Make sure:
 * 1. Market resolution time has passed
 * 2. Market has bets on both sides
 */
async function main() {
    const [signer] = await ethers.getSigners();
    console.log("Testing with account:", signer.address);

    // Get contract instance
    const CompleteMarkets = await ethers.getContractFactory("CompleteMarkets");
    const completeMarkets = CompleteMarkets.attach(completeMarketsAddress);

    // Market ID (update this)
    const marketId = process.env.MARKET_ID || "0";
    console.log("\n📊 Resolving Market ID:", marketId);

    // Get market details
    const market = await completeMarkets.markets(marketId);
    if (market.marketId.toString() !== marketId) {
        console.log("❌ Market does not exist!");
        process.exit(1);
    }

    console.log("   Description:", market.description);
    console.log("   Target Price: $", ethers.formatEther(market.targetPrice));
    console.log("   Resolution Time:", new Date(Number(market.resolutionTime) * 1000).toISOString());
    console.log("   Current Time:", new Date().toISOString());
    console.log("   Is Resolved:", market.isResolved);

    if (market.isResolved) {
        console.log("\n⚠️  Market already resolved!");
        console.log("   Outcome:", market.outcome ? "YES won" : "NO won");
        process.exit(0);
    }

    if (block.timestamp < Number(market.resolutionTime)) {
        console.log("\n❌ Resolution time not reached yet!");
        console.log("   Wait until:", new Date(Number(market.resolutionTime) * 1000).toISOString());
        process.exit(1);
    }

    // Get current price from FTSO
    console.log("\n🔍 Getting current price from FTSO...");
    const currentPrice = await completeMarkets.getCurrentPrice(market.feedId);
    console.log("   Current Price: $", ethers.formatEther(currentPrice));
    console.log("   Target Price: $", ethers.formatEther(market.targetPrice));

    // Resolve market
    console.log("\n⏳ Resolving market transaction...");
    const resolveTx = await completeMarkets.resolveMarket(marketId);
    console.log("   Transaction hash:", resolveTx.hash);

    const receipt = await resolveTx.wait();
    console.log("   ✅ Transaction confirmed in block:", receipt?.blockNumber);

    // Get resolved market state
    const resolvedMarket = await completeMarkets.markets(marketId);
    console.log("\n🎉 Market resolved!");
    console.log("   Outcome:", resolvedMarket.outcome ? "YES won ✅" : "NO won ✅");
    console.log("   Final Price: $", ethers.formatEther(currentPrice));

    // Show who can redeem
    console.log("\n💰 Winners can now redeem their shares:");
    console.log("   Use: npx hardhat run scripts/completeMarkets/test_redeem.ts --network coston2");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
