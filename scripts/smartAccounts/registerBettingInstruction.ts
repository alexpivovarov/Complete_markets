/**
 * Register a custom instruction for betting on CompleteMarkets via smart account
 * Usage: MARKET_ID=0 IS_YES=true COLLATERAL_AMOUNT=10000000000000000000 npx hardhat run scripts/smartAccounts/registerBettingInstruction.ts --network coston2
 */

import { web3 } from "hardhat";
import { registerBettingInstruction } from "../utils/smartAccounts";

async function main() {
    const marketId = parseInt(process.env.MARKET_ID || "0");
    const isYes = process.env.IS_YES === "true" || process.env.IS_YES === "1";
    const collateralAmount = BigInt(process.env.COLLATERAL_AMOUNT || "10000000000000000000"); // 10 FXRP default

    console.log("📝 Registering betting instruction...");
    console.log(`   Market ID: ${marketId}`);
    console.log(`   Bet Type: ${isYes ? "Yes" : "No"}`);
    console.log(`   Collateral: ${collateralAmount.toString()} wei`);

    const { memo, requiredGas } = await registerBettingInstruction(marketId, isYes, collateralAmount);

    console.log("\n✅ Betting instruction registered!");
    console.log(`   Memo: ${memo}`);
    console.log(`   Required Gas: ${requiredGas.toString()} wei`);
    console.log("\n💡 Next steps:");
    console.log("   1. Fund your personal account with FXRP and gas");
    console.log("   2. Send XRPL payment to operator address with this memo");
    console.log("   3. Betting will execute automatically via smart account");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });

