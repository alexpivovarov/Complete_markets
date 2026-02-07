import * as dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

/**
 * Test XRPL account balance
 */
async function main() {
    const xrplSecret = process.env.XRPL_SECRET;

    if (!xrplSecret) {
        console.error("❌ XRPL_SECRET not found in .env file!");
        process.exit(1);
    }

    try {
        const { Client, Wallet } = await import("xrpl");
        const wallet = Wallet.fromSeed(xrplSecret);

        console.log(`🔍 Checking XRPL account...\n`);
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
            const balanceXRP = parseFloat(balance) / 1_000_000;

            console.log(`💰 Balance: ${balanceXRP} XRP\n`);

            if (balanceXRP >= 20) {
                console.log("✅ Account has sufficient balance!");
                console.log("   Automatic payments should work now.\n");
            } else if (balanceXRP > 0) {
                console.log("⚠️  Low balance!");
                console.log(
                    `   You have ${balanceXRP} XRP, but need at least 20 XRP for reliable automatic payments.\n`
                );
            } else {
                console.log("❌ Account has no XRP!");
                console.log("   Please fund this account from the testnet faucet.\n");
            }
        } catch (error: any) {
            if (error.message?.includes("actNotFound")) {
                console.log("❌ Account doesn't exist yet!");
                console.log("   Please fund it first from: https://xrpl.org/xrp-testnet-faucet.html\n");
            } else {
                throw error;
            }
        } finally {
            await client.disconnect();
        }
    } catch (error: any) {
        console.error("❌ Error:", error.message);
        process.exit(1);
    }
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
