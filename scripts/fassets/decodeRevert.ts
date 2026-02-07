import { ethers } from "hardhat";

/**
 * Decode revert reason from failed transaction
 * Usage: npx hardhat run scripts/fassets/decodeRevert.ts --network coston2
 */
const FAILED_TX_HASH = "0x959c891d975df3d45614f71fa7ff45ddd32c00dd690833dd2a0833b41017cbe9";

async function main() {
    const provider = ethers.provider;
    console.log(`🔍 Decoding revert reason for transaction: ${FAILED_TX_HASH}\n`);

    try {
        // Get transaction receipt
        const receipt = await provider.getTransactionReceipt(FAILED_TX_HASH);
        console.log("📋 Transaction Receipt:");
        console.log("   Status:", receipt.status === 1 ? "✅ Success" : "❌ Failed");
        console.log("   Block:", receipt.blockNumber);
        console.log("   Gas Used:", receipt.gasUsed.toString());
        console.log("   To:", receipt.to);

        if (receipt.status === 0) {
            console.log("\n❌ Transaction reverted (status 0)");

            // Try to get the revert reason from the transaction
            const tx = await provider.getTransaction(FAILED_TX_HASH);
            console.log("\n📝 Transaction Details:");
            console.log("   From:", tx.from);
            console.log("   To:", tx.to);
            console.log("   Data length:", tx.data.length);

            // Try to decode using common revert selectors
            const commonReverts = {
                "0x08c379a0": "Error(string)",
                "0x4e487b71": "Panic(uint256)",
            };

            // Check if we can decode the revert reason
            // Note: The revert reason might be in the receipt logs or we need to simulate the call
            console.log("\n💡 To get the exact revert reason, you may need to:");
            console.log("   1. Simulate the transaction call");
            console.log("   2. Check the contract's require/revert statements");
            console.log("   3. Use a tool like Tenderly or a local node to trace the execution");
        }
    } catch (error: any) {
        console.error("❌ Error:", error.message);
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
