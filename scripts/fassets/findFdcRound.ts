import { prepareAttestationRequestBase, submitAttestationRequest } from "../utils/fdc";

/**
 * Helper script to find the FDC round ID for your XRPL transaction
 * Run this after sending XRP payment, wait a few minutes for FDC to process
 *
 * Usage: npx hardhat run scripts/fassets/findFdcRound.ts --network coston2
 */
async function main() {
    const { COSTON2_DA_LAYER_URL, VERIFIER_URL_TESTNET, VERIFIER_API_KEY_TESTNET } = process.env;

    if (!COSTON2_DA_LAYER_URL || !VERIFIER_URL_TESTNET) {
        console.log("❌ Missing required environment variables:");
        console.log("   COSTON2_DA_LAYER_URL");
        console.log("   VERIFIER_URL_TESTNET");
        console.log("\nAdd these to your .env file");
        process.exit(1);
    }

    // API key is optional, use empty string if not provided
    const apiKey = VERIFIER_API_KEY_TESTNET || "";

    // Your XRPL transaction hash (from Step 2) - can be passed via env var
    const transactionId = (
        process.env.XRPL_TX_HASH || "F820942798EA2DCF79F69DD8B395F9C93101576107546144ADF48A2D26408419"
    ).toLowerCase();

    console.log("🔍 Finding FDC round for XRPL transaction:");
    console.log("   Transaction:", transactionId);
    console.log("");

    // Prepare request
    const requestBody = {
        transactionId: transactionId,
        inUtxo: "0",
        utxo: "0",
    };

    const url = `${VERIFIER_URL_TESTNET}/verifier/xrp/Payment/prepareRequest`;
    const request = await prepareAttestationRequestBase(url, apiKey, "Payment", "testXRP", requestBody);

    console.log("📝 Prepared request:");
    console.log("   ABI Encoded:", request.abiEncodedRequest.substring(0, 50) + "...");
    console.log("");

    // Submit request to FDC on-chain (via FDC Hub contract)
    console.log("⏳ Submitting request to FDC Hub contract...");
    const roundId = await submitAttestationRequest(request.abiEncodedRequest);

    console.log("✅ Request submitted!");
    console.log("   Round ID:", roundId);
    console.log("");
    console.log("⏳ Waiting for round to finalize (this can take 3-5 minutes)...");
    console.log("");
    console.log("📝 To execute minting, run:");
    console.log(`   FDC_ROUND_ID=${roundId} npx hardhat run scripts/fassets/executeMinting.ts --network coston2`);
    console.log("");
    console.log("💡 Or update executeMinting.ts with:");
    console.log(`   const TARGET_ROUND_ID = ${roundId};`);
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
