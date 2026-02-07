import { ethers } from "hardhat";
import { completeMarketsAddress, fxrpTokenAddress } from "./deploys";

/**
 * Test: Place a bet on a market using FXRP collateral
 * Usage: npx hardhat run scripts/completeMarkets/test_place_bet.ts --network coston2
 *
 * Make sure to:
 * 1. Deploy the contract first
 * 2. Create a market first
 * 3. Have FXRP tokens in your wallet
 */
async function main() {
    const [signer] = await ethers.getSigners();
    console.log("Testing with account:", signer.address);

    // Get contract instances
    const CompleteMarkets = await ethers.getContractFactory("CompleteMarkets");
    const completeMarkets = CompleteMarkets.attach(completeMarketsAddress);

    const ERC20 = await ethers.getContractFactory("IERC20");
    const fxrp = ERC20.attach(fxrpTokenAddress);

    // Check FXRP balance
    const balance = await fxrp.balanceOf(signer.address);
    console.log("\n💰 FXRP Balance:", ethers.formatEther(balance));

    if (balance === 0n) {
        console.log("❌ No FXRP balance! You need FXRP to place bets.");
        console.log("   Get FXRP by minting from XRP using the FAssets system.");
        process.exit(1);
    }

    // Market ID (update this after creating a market)
    const marketId = process.env.MARKET_ID || "0";
    console.log("\n📊 Placing bet on Market ID:", marketId);

    // Check market exists
    const market = await completeMarkets.markets(marketId);
    if (market.marketId.toString() !== marketId) {
        console.log("❌ Market does not exist! Create a market first.");
        process.exit(1);
    }

    console.log("   Market Description:", market.description);
    console.log("   Resolution Time:", new Date(Number(market.resolutionTime) * 1000).toISOString());

    // Bet parameters
    const isYes = true; // Betting YES
    const collateralAmount = ethers.parseEther("1.0"); // 1 FXRP

    console.log("\n🎲 Placing bet:");
    console.log("   Side:", isYes ? "YES" : "NO");
    console.log("   Collateral:", ethers.formatEther(collateralAmount), "FXRP");

    // Approve FXRP spending
    console.log("\n⏳ Approving FXRP spending...");
    const approveTx = await fxrp.approve(completeMarketsAddress, collateralAmount);
    await approveTx.wait();
    console.log("   ✅ Approved");

    // Place bet
    console.log("\n⏳ Placing bet transaction...");
    const betTx = await completeMarkets.placeBet(marketId, isYes, collateralAmount);
    console.log("   Transaction hash:", betTx.hash);

    const receipt = await betTx.wait();
    console.log("   ✅ Transaction confirmed in block:", receipt?.blockNumber);

    // Get updated market state
    const updatedMarket = await completeMarkets.markets(marketId);
    const userYesShares = await completeMarkets.yesShares(signer.address, marketId);
    const userNoShares = await completeMarkets.noShares(signer.address, marketId);

    console.log("\n📊 Updated Market State:");
    console.log("   Total YES Collateral:", ethers.formatEther(updatedMarket.totalYesCollateral), "FXRP");
    console.log("   Total NO Collateral:", ethers.formatEther(updatedMarket.totalNoCollateral), "FXRP");
    console.log("\n👤 Your Position:");
    console.log("   YES Shares:", ethers.formatEther(userYesShares));
    console.log("   NO Shares:", ethers.formatEther(userNoShares));

    // Get token balances
    const tokens = await completeMarkets.marketTokens(marketId);
    const YesToken = await ethers.getContractFactory("YesNoToken");
    const yesToken = YesToken.attach(tokens.yesToken);
    const yesBalance = await yesToken.balanceOf(signer.address);

    console.log("   YES Token Balance:", ethers.formatEther(yesBalance));

    console.log("\n✅ Bet placed successfully!");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
