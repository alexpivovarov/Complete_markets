import { ethers } from "hardhat";
import { getAssetManagerFXRP } from "../utils/getters";

/**
 * Check your FXRP balance
 * Usage: npx hardhat run scripts/fassets/checkFXRPBalance.ts --network coston2
 */
async function main() {
    const [signer] = await ethers.getSigners();
    const yourAddress = signer.address;
    console.log(`🔍 Checking FXRP balance for: ${yourAddress}\n`);

    const assetManager = await getAssetManagerFXRP();
    const fxrpAddress = await assetManager.fAsset();
    console.log(`📋 FXRP Token Address: ${fxrpAddress}\n`);

    // Get ERC20 token contract
    const fxrpToken = await ethers.getContractAt(
        [
            "function balanceOf(address account) view returns (uint256)",
            "function decimals() view returns (uint8)",
            "function symbol() view returns (string)",
        ],
        fxrpAddress
    );

    const balance = await fxrpToken.balanceOf(yourAddress);
    const decimals = await fxrpToken.decimals();
    const symbol = await fxrpToken.symbol();

    const balanceFormatted = ethers.formatUnits(balance, decimals);

    console.log("💰 FXRP Balance:");
    console.log(`   Raw: ${balance.toString()}`);
    console.log(`   Formatted: ${balanceFormatted} ${symbol}`);

    if (balance === 0n) {
        console.log("\n⚠️  You don't have any FXRP yet.");
        console.log("   You need to complete the minting process:");
        console.log("   1. Reserve collateral");
        console.log("   2. Send XRP payment");
        console.log("   3. Execute minting");
    } else {
        console.log(`\n✅ You have ${balanceFormatted} ${symbol}!`);
        console.log("\n🌐 View on Coston2 Explorer:");
        console.log(`   Your Address: https://coston2-explorer.flare.network/address/${yourAddress}`);
        console.log(`   FXRP Token: https://coston2-explorer.flare.network/token/${fxrpAddress}`);
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
