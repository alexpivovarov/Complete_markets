import { prepareAttestationRequestBase } from "../utils/fdc";

// Quick script to get exact requestBytes for manual curl testing
const { VERIFIER_URL_TESTNET, VERIFIER_API_KEY_TESTNET } = process.env;

const transactionId = "523C47B377655881C6B5D035C7CA6509F5EDD67D6C207D8B428CF294BDBE10DC".toLowerCase();
const inUtxo = "0";
const utxo = "0";

async function main() {
    const requestBody = {
        transactionId: transactionId,
        inUtxo: inUtxo,
        utxo: utxo,
    };

    const url = `${VERIFIER_URL_TESTNET}/verifier/xrp/Payment/prepareRequest`;
    const apiKey = VERIFIER_API_KEY_TESTNET || "00000000-0000-0000-0000-000000000000";

    const request = await prepareAttestationRequestBase(url, apiKey, "Payment", "testXRP", requestBody);

    console.log("\n✅ Exact requestBytes for curl testing:\n");
    console.log(request.abiEncodedRequest);
    console.log("\n📋 Copy this value and use it in the curl command.\n");
}

main().catch(console.error);
