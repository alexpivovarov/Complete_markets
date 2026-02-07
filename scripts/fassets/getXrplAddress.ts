import * as dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

/**
 * Get XRPL address from secret
 */
async function main() {
    const xrplSecret = process.env.XRPL_SECRET;

    if (!xrplSecret) {
        console.error("❌ XRPL_SECRET not found in .env file!");
        process.exit(1);
    }

    try {
        const { Wallet } = await import("xrpl");
        const wallet = Wallet.fromSeed(xrplSecret);

        console.log("📍 Backend XRPL Address:");
        console.log(`   ${wallet.address}\n`);
        console.log("💡 To fund this account:");
        console.log("   1. Go to: https://xrpl.org/xrp-testnet-faucet.html");
        console.log(`   2. Enter address: ${wallet.address}`);
        console.log("   3. Request testnet XRP");
        console.log("   4. Wait for confirmation\n");
    } catch (error: any) {
        console.error("❌ Error:", error.message);
        process.exit(1);
    }
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
