import { ethers } from "hardhat";
import { getAssetManagerFXRP } from "./utils/getters";
import { prepareAttestationRequestBase, retrieveDataAndProofBase } from "./utils/fdc";

/**
 * Debug script to replay a failed executeMinting transaction and reveal the revert reason
 * Usage: npx hardhat run scripts/debugRevert.ts --network coston2
 */
const FAILED_TX_HASH = "0xf77e56a0cd6b6b0b9bc43fce4d1e8c2681db55a5b957c4d71a6f13514d1cd76a";
const COLLATERAL_RESERVATION_ID = 25922595;
const TARGET_ROUND_ID = 1244982;
const TRANSACTION_ID = "50CFE2F36E9DF5EB09DC45ACC109A32321006456B9A91F90E33011826035E163".toLowerCase();

const { COSTON2_DA_LAYER_URL, VERIFIER_URL_TESTNET, VERIFIER_API_KEY_TESTNET } = process.env;

async function main() {
    const provider = ethers.provider;
    console.log(`🔍 Debugging failed transaction: ${FAILED_TX_HASH}\n`);

    // Get the failed transaction
    const tx = await provider.getTransaction(FAILED_TX_HASH);
    if (!tx) {
        console.error("❌ Transaction not found");
        process.exit(1);
    }

    console.log("📋 Transaction Details:");
    console.log("   From:", tx.from);
    console.log("   To:", tx.to);
    console.log("   Block Number:", tx.blockNumber);
    console.log("   Data length:", tx.data.length, "bytes\n");

    // Get the receipt to check status
    const receipt = await provider.getTransactionReceipt(FAILED_TX_HASH);
    console.log("📋 Receipt Details:");
    console.log("   Status:", receipt.status === 1 ? "✅ Success" : "❌ Failed");
    console.log("   Gas Used:", receipt.gasUsed.toString());
    console.log("   Block Number:", receipt.blockNumber);
    console.log("");

    if (receipt.status === 1) {
        console.log("✅ Transaction succeeded, nothing to debug");
        return;
    }

    // Get the block to replay at the exact state
    const block = await provider.getBlock(receipt.blockNumber);
    console.log("📋 Block Details:");
    console.log("   Block Number:", block.number);
    console.log("   Timestamp:", new Date(Number(block.timestamp) * 1000).toISOString());
    console.log("");

    // Get the asset manager contract to decode the transaction
    const assetManager = await getAssetManagerFXRP();
    const contractAddress = assetManager.address;

    // Get the contract ABI to decode
    const AssetManager = artifacts.require("IAssetManager");
    const iface = new ethers.Interface(AssetManager.abi);

    try {
        const decoded = iface.parseTransaction({ data: tx.data });
        console.log("📋 Decoded Transaction:");
        console.log("   Function:", decoded.name);
        console.log("   Args count:", decoded.args.length);
        console.log("");

        // Get the proof data (same as executeMinting would use)
        console.log("🔍 Fetching proof data...");
        const fdcRequest = await prepareAttestationRequestBase(
            `${VERIFIER_URL_TESTNET}/verifier/xrp/Payment/prepareRequest`,
            VERIFIER_API_KEY_TESTNET || "00000000-0000-0000-0000-000000000000",
            "Payment",
            "testXRP",
            {
                transactionId: TRANSACTION_ID,
                inUtxo: "0",
                utxo: "0",
            }
        );

        const proof = await retrieveDataAndProofBase(
            `${COSTON2_DA_LAYER_URL}/api/v1/fdc/proof-by-request-round-raw`,
            fdcRequest.abiEncodedRequest,
            TARGET_ROUND_ID,
            VERIFIER_API_KEY_TESTNET || "00000000-0000-0000-0000-000000000000",
            5,
            false
        );

        console.log("✅ Proof retrieved");
        console.log("   Proof length:", proof.proof.length);
        console.log("   Has response_hex:", !!proof.response_hex);
        console.log("");

        // Prepare the call data
        const IPaymentVerification = artifacts.require("IPaymentVerification");
        const responseType = IPaymentVerification._json.abi[0].inputs[0].components[1];
        const { web3 } = await import("hardhat");

        // Decode response_hex to get the data structure
        const decodedResponse = web3.eth.abi.decodeParameter(responseType, proof.response_hex);

        console.log("📋 Decoded Response Details:");
        console.log("   Attestation Type:", decodedResponse.attestationType);
        console.log("   Source ID:", decodedResponse.sourceId);
        console.log("   Voting Round:", decodedResponse.votingRound.toString());
        console.log("   Transaction ID:", decodedResponse.requestBody?.transactionId);
        console.log("   Payment Address:", decodedResponse.responseBody?.receivingAddressHash);
        console.log("   Spent Amount:", decodedResponse.responseBody?.spentAmount?.toString());
        console.log("");

        // Calculate what the contract will hash
        const encodedData = web3.eth.abi.encodeParameter(responseType, decodedResponse);
        const hash = web3.utils.keccak256(encodedData);
        console.log("📋 Proof Verification Details:");
        console.log("   Encoded data length:", encodedData.length, "chars");
        console.log("   Keccak256 hash:", hash);
        console.log("   Merkle proof length:", proof.proof.length);
        console.log("");

        // Check reservation details
        const reservationInfo = await assetManager.collateralReservationInfo(COLLATERAL_RESERVATION_ID);
        console.log("📋 Reservation Details:");
        console.log("   Payment Reference:", reservationInfo.paymentReference);
        console.log("   Payment Address:", reservationInfo.paymentAddress);
        console.log("   Value UBA:", reservationInfo.valueUBA.toString());
        console.log("   Status:", reservationInfo.status.toString());
        console.log("");

        // Check if payment reference matches
        const paymentRefFromProof = decodedResponse.responseBody?.standardPaymentReference;
        console.log("🔍 Payment Reference Check:");
        console.log("   Reservation payment ref:", reservationInfo.paymentReference);
        console.log("   Proof payment ref:", paymentRefFromProof);
        console.log("   Match:", reservationInfo.paymentReference.toLowerCase() === paymentRefFromProof?.toLowerCase());
        console.log("");

        // Replay the transaction using call
        console.log("🔄 Replaying transaction with provider.call...");
        console.log("   Reservation ID:", COLLATERAL_RESERVATION_ID);
        console.log("   Block Number:", receipt.blockNumber);
        console.log("   Contract Address:", contractAddress);
        console.log("");

        // Prepare the call data exactly as the transaction did
        const callData = iface.encodeFunctionData("executeMinting", [
            {
                merkleProof: proof.proof,
                data: decodedResponse,
            },
            COLLATERAL_RESERVATION_ID,
        ]);

        try {
            // Call at the exact block where it failed (or block before)
            const result = await provider.call({
                to: contractAddress,
                data: callData,
                blockTag: receipt.blockNumber, // Use the same block
            });

            console.log("✅ Call succeeded (unexpected - transaction should have failed)");
            console.log("   Result:", result);
        } catch (error: any) {
            console.log("❌ Call reverted (expected)");
            console.log("");

            // Try to extract revert reason
            const errorData = error.data || error.error?.data || error.reason;
            if (errorData) {
                console.log("📋 Revert Data:");
                console.log("   Raw:", errorData);
                console.log("");

                // Try to decode as Error(string)
                try {
                    const decodedError = iface.parseError(errorData);
                    console.log("✅ Decoded Revert Reason:");
                    console.log("   Error Name:", decodedError.name);
                    console.log("   Error Args:", JSON.stringify(decodedError.args, null, 2));
                    console.log("   Error Signature:", decodedError.signature);
                } catch (decodeError) {
                    console.log("⚠️  Could not decode as standard Error(string)");
                    console.log("   Trying to decode as custom error...");

                    // Try common FAssets error signatures
                    const commonErrors = [
                        "InvalidProof()",
                        "NotAuthorized()",
                        "PaymentMismatch()",
                        "ReservationExpired()",
                        "ReservationNotFound()",
                    ];

                    for (const errorSig of commonErrors) {
                        try {
                            const errorIface = new ethers.Interface([`error ${errorSig}`]);
                            const decoded = errorIface.parseError(errorData);
                            console.log(`✅ Matched Error: ${errorSig}`);
                            break;
                        } catch {
                            // Continue trying
                        }
                    }
                }
            } else {
                console.log("⚠️  No error data found in revert");
                console.log("   Error message:", error.message);
            }

            // Also try to get the reason from the error message
            if (error.reason) {
                console.log("   Reason:", error.reason);
            }
        }
    } catch (error: any) {
        console.error("❌ Error during debugging:");
        console.error("   ", error.message);
        if (error.stack) {
            console.error("\nStack:", error.stack);
        }
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
