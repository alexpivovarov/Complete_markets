import { run, web3 } from "hardhat";
import { getAssetManagerFXRP } from "../utils/getters";
import { prepareAttestationRequestBase, retrieveDataAndProofBase } from "../utils/fdc";
import { IAssetManagerInstance } from "../../typechain-types";
import { logEvents } from "../utils/core";

// yarn hardhat run scripts/fassets/executeMinting.ts --network coston2

// Environment variables
const { COSTON2_DA_LAYER_URL, VERIFIER_URL_TESTNET, VERIFIER_API_KEY_TESTNET } = process.env;

// Updated with your reservation details - can be passed via env var
const COLLATERAL_RESERVATION_ID = process.env.COLLATERAL_RESERVATION_ID ? parseInt(process.env.COLLATERAL_RESERVATION_ID) : 25923557;

// FDC round id - you'll need to find this after the XRPL transaction is processed
// This will be updated after you run the prepareRequest step
const TARGET_ROUND_ID = process.env.FDC_ROUND_ID ? parseInt(process.env.FDC_ROUND_ID) : 0;

// FDC request data
const attestationTypeBase = "Payment";
const sourceIdBase = "testXRP";
const verifierUrlBase = VERIFIER_URL_TESTNET;
const urlTypeBase = "xrp";

// Your XRPL transaction hash (from Step 2) - can be passed via env var
const transactionId = (process.env.XRPL_TX_HASH || "F820942798EA2DCF79F69DD8B395F9C93101576107546144ADF48A2D26408419").toLowerCase();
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
    // Use -raw endpoint to get response_hex directly (like Payment example)
    const url = `${COSTON2_DA_LAYER_URL}/api/v1/fdc/proof-by-request-round-raw`;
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
            const proof = await retrieveDataAndProofBase(url, exactRequestBytes, tryRoundId, apiKey, 5, false); // Shorter timeout, don't try adjacent rounds here
            // Check for response_hex (raw endpoint) or response (non-raw endpoint)
            if (proof && (proof.response_hex || proof.response)) {
                console.log(`✅ Proof found in round ${tryRoundId}!`);
                return proof; // Immediately return on success - don't try other rounds
            }
        } catch (error: any) {
            // Only continue to next round if it's a timeout or "not found" error
            // If we got a 200 but no proof, that's unexpected - rethrow
            if (
                error.message.includes("Timeout") ||
                error.message.includes("not found") ||
                error.message.includes("404")
            ) {
                console.log(`   ⏳ Round ${tryRoundId}: ${error.message}, trying next...\n`);
                continue;
            }
            throw error; // Re-throw unexpected errors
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
    // We need to decode the response properly (like Payment example does)
    console.log("🚀 Preparing executeMinting call...");
    console.log("   Reservation ID:", COLLATERAL_RESERVATION_ID);
    console.log("   Proof array length:", proof.proof.length);
    console.log("   Response keys:", proof.response ? Object.keys(proof.response).join(", ") : "N/A");

    // Check reservation status first
    console.log("\n🔍 Checking reservation status...");
    const reservationInfo = await assetManager.collateralReservationInfo(COLLATERAL_RESERVATION_ID);
    console.log("   Reservation status:", reservationInfo.status.toString());
    if (reservationInfo.status.toString() !== "0") {
        console.error(`\n❌ Reservation status is ${reservationInfo.status.toString()} (not 0 = ACTIVE)`);
        console.error("   This reservation has expired or already been used!");
        console.error("   You need to create a new reservation.");
        process.exit(1);
    }
    console.log("   ✅ Reservation is ACTIVE\n");

    // executeMinting expects ABI-encoded attestation response bytes
    // Use response_hex directly from DA layer (raw endpoint) - no encoding needed
    if (!proof.response_hex) {
        throw new Error("❌ response_hex not found in proof. Make sure you're using the -raw endpoint.");
    }

    console.log("   Using response_hex directly (ABI-encoded bytes)");
    console.log("   Response hex length:", proof.response_hex.length, "chars");

    // Decode response_hex to get the structured data for executeMinting
    // This is the same pattern as Payment example
    const IPaymentVerification = artifacts.require("IPaymentVerification");
    const responseType = IPaymentVerification._json.abi[0].inputs[0].components[1];
    const decodedResponse = web3.eth.abi.decodeParameter(responseType, proof.response_hex);

    console.log("   Decoded response keys:", Object.keys(decodedResponse).join(", "));
    console.log("   Transaction ID:", decodedResponse.requestBody?.transactionId);
    console.log("   Voting round:", decodedResponse.votingRound);

    // Get balance before transaction to verify success
    const { ethers } = await import("hardhat");
    const [signer] = await ethers.getSigners();
    const fxrpAddress = await assetManager.fAsset();
    const fxrpToken = await ethers.getContractAt(
        ["function balanceOf(address account) view returns (uint256)", "function decimals() view returns (uint8)"],
        fxrpAddress
    );
    const balanceBefore = await fxrpToken.balanceOf(signer.address);
    const decimals = await fxrpToken.decimals();
    console.log(`\n💰 Balance before: ${ethers.formatUnits(balanceBefore, decimals)} FXRP`);

    let tx;
    let txHash: string | undefined;
    let receipt: any;
    try {
        tx = await assetManager.executeMinting(
            {
                merkleProof: proof.proof, // Merkle proof array (bytes32[])
                data: decodedResponse, // Decoded response (properly structured)
            },
            COLLATERAL_RESERVATION_ID,
            { gas: 500000 } // Add gas limit
        );
        txHash = tx.tx;
        receipt = tx.receipt;
        console.log("✅ Transaction successful!");
        console.log("📝 Transaction hash:", txHash);
        console.log("📊 Gas used:", receipt.gasUsed);

        // Parse execute minting log events
        parseEvents(receipt);
        
        // Verify balance change to confirm success
        const balanceAfter = await fxrpToken.balanceOf(signer.address);
        const balanceDiff = balanceAfter - balanceBefore;
        const balanceDiffFormatted = ethers.formatUnits(balanceDiff, decimals);
        
        console.log(`\n💰 Balance after: ${ethers.formatUnits(balanceAfter, decimals)} FXRP`);
        console.log(`   Change: ${balanceDiffFormatted} FXRP`);
        
        if (balanceDiff > 0n) {
            console.log(`\n✅ Minting confirmed! You received ${balanceDiffFormatted} FXRP`);
            console.log(`   Transaction: https://coston2-explorer.flare.network/tx/${txHash}`);
        } else {
            console.log("\n⚠️  Warning: Balance did not increase. Transaction may have failed.");
        }
    } catch (error: any) {
        // Extract transaction hash from error if available
        txHash = error.tx || error.transactionHash;
        receipt = error.receipt;
        
        console.error("⚠️  Transaction reported as failed by truffle-contract");
        console.error("   Error:", error.message);
        if (txHash) {
            console.log("   Transaction hash:", txHash);
        }
        
        // Verify actual on-chain status
        if (txHash) {
            console.log("\n🔍 Verifying transaction on-chain...");
            try {
                const provider = ethers.provider;
                const onChainReceipt = await provider.getTransactionReceipt(txHash);
                if (onChainReceipt) {
                    console.log("   Block Number:", onChainReceipt.blockNumber);
                    console.log("   Status:", onChainReceipt.status === 1 ? "✅ SUCCESS" : "❌ FAILED");
                    console.log("   Gas Used:", onChainReceipt.gasUsed.toString());
                    
                    // Check balance change
                    const balanceAfter = await fxrpToken.balanceOf(signer.address);
                    const balanceDiff = balanceAfter - balanceBefore;
                    const balanceDiffFormatted = ethers.formatUnits(balanceDiff, decimals);
                    
                    console.log(`\n💰 Balance after: ${ethers.formatUnits(balanceAfter, decimals)} FXRP`);
                    console.log(`   Change: ${balanceDiffFormatted} FXRP`);
                    
                    if (onChainReceipt.status === 1 || balanceDiff > 0n) {
                        console.log("\n✅ TRANSACTION ACTUALLY SUCCEEDED!");
                        console.log(`   You received ${balanceDiffFormatted} FXRP`);
                        console.log(`   Transaction: https://coston2-explorer.flare.network/tx/${txHash}`);
                        return; // Exit successfully
                    }
                }
            } catch (verifyError: any) {
                console.log("   ⚠️  Could not verify on-chain:", verifyError.message);
            }
        }
        
        // If we get here, transaction likely failed
        console.error("\n❌ Transaction failed!");
        if (error.data) {
            console.error("   Data:", error.data);
        }
        console.log("\n💡 Possible issues:");
        console.log("   1. Collateral reservation expired or already used");
        console.log("   2. Reservation ID mismatch");
        console.log("   3. Insufficient gas");
        console.log("   4. Data format mismatch");
        throw error;
    }
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
