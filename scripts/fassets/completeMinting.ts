// import { ethers } from "ethers"; // Unused for now
import * as dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

// Get from environment or prompt
const RESERVATION_ID = process.env.COLLATERAL_RESERVATION_ID || process.env.RESERVATION_ID;
const XRPL_TX_HASH = process.env.XRPL_TX_HASH;

async function main() {
    console.log("🔄 Completing FXRP Minting Process\n");

    if (!RESERVATION_ID) {
        console.error("❌ COLLATERAL_RESERVATION_ID or RESERVATION_ID not set!");
        console.log("\nUsage:");
        console.log(
            "  COLLATERAL_RESERVATION_ID=<id> XRPL_TX_HASH=<hash> npx hardhat run scripts/fassets/completeMinting.ts --network coston2"
        );
        process.exit(1);
    }

    if (!XRPL_TX_HASH) {
        console.error("❌ XRPL_TX_HASH not set!");
        console.log("\nUsage:");
        console.log(
            "  COLLATERAL_RESERVATION_ID=<id> XRPL_TX_HASH=<hash> npx hardhat run scripts/fassets/completeMinting.ts --network coston2"
        );
        process.exit(1);
    }

    const reservationId = parseInt(RESERVATION_ID);
    console.log(`📝 Reservation ID: ${reservationId}`);
    console.log(`🔗 XRPL Transaction: ${XRPL_TX_HASH}\n`);

    // Step 1: Find FDC Round
    console.log("🔍 Step 1: Finding FDC Round...");
    const { exec } = await import("child_process");
    const { promisify } = await import("util");
    const execAsync = promisify(exec);

    try {
        const findRoundScript = path.resolve(__dirname, "findFdcRound.ts");
        const { stdout: roundOutput } = await execAsync(
            `cd ${path.resolve(__dirname, "../..")} && XRPL_TX_HASH=${XRPL_TX_HASH} npx hardhat run ${findRoundScript} --network coston2`,
            { maxBuffer: 10 * 1024 * 1024 }
        );

        const roundMatch = roundOutput.match(/Round ID: (\d+)/);
        if (!roundMatch) {
            throw new Error("Failed to find FDC round");
        }

        const fdcRoundId = parseInt(roundMatch[1]);
        console.log(`✅ Found FDC Round: ${fdcRoundId}\n`);

        // Step 2: Execute Minting
        console.log("🔄 Step 2: Executing minting...");
        const executeScript = path.resolve(__dirname, "executeMinting.ts");
        const { stdout: mintOutput } = await execAsync(
            `cd ${path.resolve(__dirname, "../..")} && COLLATERAL_RESERVATION_ID=${reservationId} XRPL_TX_HASH=${XRPL_TX_HASH} FDC_ROUND_ID=${fdcRoundId} npx hardhat run ${executeScript} --network coston2`,
            { maxBuffer: 10 * 1024 * 1024 }
        );

        console.log(mintOutput);

        if (mintOutput.includes("Minting confirmed") || mintOutput.includes("TRANSACTION ACTUALLY SUCCEEDED")) {
            const txMatch = mintOutput.match(/Transaction hash: (0x[a-fA-F0-9]+)/);
            console.log("\n✅ SUCCESS! FXRP minted!");
            if (txMatch) {
                console.log(`🔗 Flare Transaction: ${txMatch[1]}`);
                console.log(`🌐 Explorer: https://coston2-explorer.flare.network/tx/${txMatch[1]}`);
            }
        } else {
            console.log("\n❌ Minting failed. Check the output above for details.");
        }
    } catch (error: any) {
        console.error("\n❌ Error:", error.message);
        if (error.stdout) console.log("Output:", error.stdout);
        if (error.stderr) console.error("Error:", error.stderr);
        process.exit(1);
    }
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
