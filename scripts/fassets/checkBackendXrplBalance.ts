import * as dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

/**
 * Check backend XRPL account balance
 * Usage: npx hardhat run scripts/fassets/checkBackendXrplBalance.ts --network coston2
 */
async function main() {
    const xrplSecret = process.env.XRPL_SECRET;

    if (!xrplSecret) {
        console.error("❌ XRPL_SECRET not found in .env file!");
        console.log("\nPlease add XRPL_SECRET to your .env file.");
        process.exit(1);
    }

    try {
        const { Client, Wallet } = await import("xrpl");
        const wallet = Wallet.fromSeed(xrplSecret);

        console.log(`🔍 Checking backend XRPL account...\n`);
        console.log(`📍 Address: ${wallet.address}\n`);

        const client = new Client("wss://s.altnet.rippletest.net:51233", {
            connectionTimeout: 30000,
        });

        await client.connect();

        try {
            const accountInfo = await client.request({
                command: "account_info",
                account: wallet.address,
            });

            const balance = accountInfo.result.account_data.Balance;
            const balanceXRP = parseFloat(balance) / 1_000_000; // XRP is in drops (1 XRP = 1,000,000 drops)

            console.log(`💰 Balance: ${balanceXRP} XRP\n`);

            if (balanceXRP < 20) {
                console.log("⚠️  WARNING: Low balance!");
                console.log(`   You need at least 20 XRP for automatic payments.\n`);
                console.log("💡 To fund this account:");
                console.log(`   1. Go to XRPL Testnet Faucet: https://xrpl.org/xrp-testnet-faucet.html`);
                console.log(`   2. Request testnet XRP for: ${wallet.address}`);
                console.log(`   3. Wait for confirmation`);
                console.log(`   4. Try the automatic payment again\n`);
            } else {
                console.log("✅ Account has sufficient balance for automatic payments!\n");
            }
        } finally {
            await client.disconnect();
        }
    } catch (error: any) {
        console.error("❌ Error:", error.message);
        if (error.message.includes("actNotFound")) {
            console.log("\n💡 This account doesn't exist yet. Fund it first:");
            console.log(`   1. Go to: https://xrpl.org/xrp-testnet-faucet.html`);
            console.log(`   2. Request testnet XRP for: ${wallet.address}`);
        }
        process.exit(1);
    }
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
