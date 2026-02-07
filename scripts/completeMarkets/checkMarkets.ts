import { ethers } from "hardhat";
import { completeMarketsAddress } from "./deploys";

/**
 * Check all markets
 * Usage: npx hardhat run scripts/completeMarkets/checkMarkets.ts --network coston2
 */
async function main() {
    const [signer] = await ethers.getSigners();
    console.log("Checking markets with account:", signer.address);

    // Get contract instance
    const CompleteMarkets = await ethers.getContractFactory("CompleteMarkets");
    const completeMarkets = CompleteMarkets.attach(completeMarketsAddress);

    // Get market count
    const marketCount = await completeMarkets.marketCount();
    console.log(`\n📊 Total Markets: ${marketCount.toString()}\n`);

    // Get all markets
    for (let i = 0; i < Number(marketCount); i++) {
        const market = await completeMarkets.markets(i);
        const tokens = await completeMarkets.marketTokens(i);

        console.log(`\n🎯 Market ID: ${i}`);
        console.log("   Description:", market.description);
        console.log("   Feed ID:", market.feedId);
        console.log("   Target Price:", ethers.formatEther(market.targetPrice), "USD");
        console.log("   Resolution Time:", new Date(Number(market.resolutionTime) * 1000).toISOString());
        console.log("   Is Resolved:", market.isResolved);
        console.log("   Outcome:", market.outcome ? "Yes Won" : "No Won");
        console.log("   Total Yes Collateral:", ethers.formatEther(market.totalYesCollateral), "FXRP");
        console.log("   Total No Collateral:", ethers.formatEther(market.totalNoCollateral), "FXRP");
        console.log("   Creator:", market.creator);
        console.log("   Yes Token:", tokens.yesToken);
        console.log("   No Token:", tokens.noToken);
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });

