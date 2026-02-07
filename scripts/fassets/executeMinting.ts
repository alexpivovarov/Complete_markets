import { getAssetManagerFXRP } from "../utils/getters";
import { getAssetManagerFXRP } from "../utils/getters";
import { prepareAttestationRequestBase, retrieveDataAndProofBase } from "../utils/fdc";
import { IAssetManagerInstance } from "../../typechain-types";
import { logEvents } from "../utils/core";

// yarn hardhat run scripts/fassets/executeMinting.ts --network coston2

// Environment variables
const { COSTON2_DA_LAYER_URL, VERIFIER_URL_TESTNET, VERIFIER_API_KEY_TESTNET } = process.env;

// Updated with your reservation details
const COLLATERAL_RESERVATION_ID = 25911152; // Your reservation ID from Step 1

// FDC round id - you'll need to find this after the XRPL transaction is processed
// This will be updated after you run the prepareRequest step
const TARGET_ROUND_ID = process.env.FDC_ROUND_ID ? parseInt(process.env.FDC_ROUND_ID) : 0;

// FDC request data
const attestationTypeBase = "Payment";
const sourceIdBase = "testXRP";
const verifierUrlBase = VERIFIER_URL_TESTNET;
const urlTypeBase = "xrp";

// Your XRPL transaction hash (from Step 2)
const transactionId = "523C47B377655881C6B5D035C7CA6509F5EDD67D6C207D8B428CF294BDBE10DC".toLowerCase();
const inUtxo = "0";
const utxo = "0";

const AssetManager = artifacts.require("IAssetManager");

// Prepare FDC request
async function prepareFdcRequest(transactionId: string, inUtxo: string, utxo: string) {
    const requestBody = {
        transactionId: transactionId,
        inUtxo: inUtxo,
        utxo: utxo,
    };

    const url = `${verifierUrlBase}/verifier/${urlTypeBase}/Payment/prepareRequest`;

    return await prepareAttestationRequestBase(
        url,
        VERIFIER_API_KEY_TESTNET,
        attestationTypeBase,
        sourceIdBase,
        requestBody
    );
}

// Get proof from FDC (waits for round to finalize and proof to be ready)
async function getProof(roundId: number) {
    // Step 1: Prepare request and get EXACT requestBytes
    console.log("📝 Step 1: Preparing FDC attestation request...");
    const fdcRequest = await prepareFdcRequest(transactionId, inUtxo, utxo);
    const exactRequestBytes = fdcRequest.abiEncodedRequest; // Store exact bytes - don't modify!

    console.log(`✅ Request prepared:`);
    console.log(
        `   Request bytes (exact): ${exactRequestBytes.substring(0, 50)}...${exactRequestBytes.substring(exactRequestBytes.length - 20)}`
    );
    console.log(`   Length: ${exactRequestBytes.length} chars\n`);

    // Step 2: Poll DA layer with exact requestBytes
    // Correct endpoint: /api/v1/fdc/proof-by-request-round (NOT -raw)
    const url = `${COSTON2_DA_LAYER_URL}/api/v1/fdc/proof-by-request-round`;
    console.log(`📡 Step 2: Polling DA Layer for proof...`);
    console.log(`   URL: ${url}`);

    // Use public testnet API key (required)
    const apiKey = VERIFIER_API_KEY_TESTNET || "00000000-0000-0000-0000-000000000000";
    console.log(`   API Key: ${apiKey.substring(0, 8)}...\n`);

    // Try the specified round first, then adjacent rounds if 404
    const roundsToTry = [roundId, roundId - 1, roundId + 1, roundId + 2];
    console.log(`   Will try rounds: ${roundsToTry.join(", ")}\n`);

    for (const tryRoundId of roundsToTry) {
        try {
            console.log(`🔍 Trying round ${tryRoundId}...`);
            const proof = await retrieveDataAndProofBase(url, exactRequestBytes, tryRoundId, apiKey, 5); // Shorter timeout per round
            if (proof && proof.response) {
                console.log(`✅ Proof found in round ${tryRoundId}!`);
                return proof;
            }
        } catch (error: any) {
            if (error.message.includes("404") || error.message.includes("not found")) {
                console.log(`   ❌ Round ${tryRoundId}: Not found, trying next...\n`);
                continue;
            }
            throw error; // Re-throw if it's not a "not found" error
        }
    }

    throw new Error(
        `❌ Proof not found in rounds ${roundsToTry.join(", ")}. Check if request was submitted correctly.`
    );
}

function parseEvents(receipt: any) {
    console.log("\nParsing events...", receipt.rawLogs);

    logEvents(receipt.rawLogs, "RedemptionTicketCreated", AssetManager.abi);

    logEvents(receipt.rawLogs, "MintingExecuted", AssetManager.abi);
}

async function main() {
    if (!TARGET_ROUND_ID || TARGET_ROUND_ID === 0) {
        console.error(
            "❌ TARGET_ROUND_ID is not set. Please set FDC_ROUND_ID environment variable or update the script."
        );
        process.exit(1);
    }

    console.log(`🔍 Fetching proof for round ${TARGET_ROUND_ID}...`);
    const proof = await getProof(TARGET_ROUND_ID);

    // FAssets FXRP asset manager on Coston2 network
    const assetManager: IAssetManagerInstance = await getAssetManagerFXRP();

    console.log("✅ Proof retrieved!");
    console.log("   Proof array length:", proof.proof ? proof.proof.length : "N/A");

    // DA layer returns { response: {...}, proof: [...] }
    // executeMinting expects: { merkleProof: bytes32[], data: Response }
    // The response object from DA layer IS the data we need (already structured correctly)
    console.log("🚀 Preparing executeMinting call...");
    console.log("   Reservation ID:", COLLATERAL_RESERVATION_ID);
    console.log("   Proof array length:", proof.proof.length);
    console.log("   Response keys:", proof.response ? Object.keys(proof.response).join(", ") : "N/A");

    // Use the response object directly - it's already in the correct format
    // The response contains: attestationType, sourceId, votingRound, lowestUsedTimestamp, requestBody, responseBody
    const mintingData = proof.response;

    console.log("   Transaction ID from response:", mintingData.requestBody?.transactionId);
    console.log("   Voting round:", mintingData.votingRound);

    try {
        const tx = await assetManager.executeMinting(
            {
                merkleProof: proof.proof, // Merkle proof array (bytes32[])
                data: mintingData, // Response object (already structured correctly)
            },
            COLLATERAL_RESERVATION_ID,
            { gas: 500000 } // Add gas limit
        );
        console.log("✅ Transaction successful!");
        console.log("📝 Transaction hash:", tx.tx);
        console.log("📊 Gas used:", tx.receipt.gasUsed);
    } catch (error: any) {
        console.error("❌ Transaction failed!");
        console.error("   Error:", error.message);
        if (error.data) {
            console.error("   Data:", error.data);
        }
        // Try to get more details about the revert
        console.log("\n💡 Possible issues:");
        console.log("   1. Collateral reservation expired or already used");
        console.log("   2. Reservation ID mismatch");
        console.log("   3. Insufficient gas");
        console.log("   4. Data format mismatch");
        throw error;
    }

    // Parse execute minting log events
    parseEvents(tx.receipt);
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
