// Helper script to verify your wallet private key matches your address
// Run: npx hardhat run scripts/verifyWallet.ts

import { ethers } from "hardhat";

function main() {
    const privateKey = process.env.PRIVATE_KEY;
    const expectedAddress = "0xf88b36C5F54e4d3C9aB91c6F5959d7c058e9Db43";

    if (!privateKey) {
        console.error("❌ PRIVATE_KEY not set in .env file");
        console.log("\n📝 To get your private key:");
        console.log("   1. If using MetaMask: Account Details → Show Private Key");
        console.log("   2. If using another wallet: Export private key");
        console.log("   3. Format: 0x... (64 hex characters)");
        process.exit(1);
    }

    try {
        // Create wallet from private key
        const wallet = new ethers.Wallet(privateKey);
        const address = wallet.address;

        console.log("\n🔍 Wallet Verification:");
        console.log(`   Private Key: ${privateKey.substring(0, 10)}...${privateKey.substring(privateKey.length - 8)}`);
        console.log(`   Derived Address: ${address}`);
        console.log(`   Expected Address: ${expectedAddress}`);

        if (address.toLowerCase() === expectedAddress.toLowerCase()) {
            console.log("\n✅ SUCCESS! Private key matches your Flare address!");
            console.log("   Your .env file is configured correctly.");
        } else {
            console.log("\n❌ WARNING: Private key does NOT match expected address!");
            console.log("   Please check your PRIVATE_KEY in .env file");
            console.log("\n💡 If you don't have the private key for this address:");
            console.log("   1. Export it from your wallet (MetaMask, etc.)");
            console.log("   2. Or create a new wallet and fund it with testnet tokens");
        }
    } catch (error: any) {
        console.error("\n❌ Error:", error.message);
        console.log("\n💡 Make sure your PRIVATE_KEY is in the correct format:");
        console.log("   - Starts with 0x");
        console.log("   - 66 characters total (0x + 64 hex chars)");
    }
}

main();
