/**
 * Test Memo Encoding
 *
 * This script tests what FXRPCollateralReservationInstruction.encode() actually returns
 * and verifies the correct memo format.
 *
 * Usage:
 * npx hardhat run scripts/smartAccounts/testMemoEncoding.ts --network coston2
 */

import { FXRPCollateralReservationInstruction } from "@flarenetwork/smart-accounts-encoder";
import { getAssetManagerFXRP } from "../utils/getters";

async function main() {
    console.log("\n=== Testing Memo Encoding ===\n");

    const assetManager = await getAssetManagerFXRP();
    const agents = await assetManager.getAvailableAgentsDetailedList(0, 20);
    const agentIndex = 0; // Use first agent for testing
    const lots = 1;

    console.log(`Testing with:`);
    console.log(`  Agent Index: ${agentIndex}`);
    console.log(`  Lots: ${lots}`);
    console.log(`  Wallet ID: 0\n`);

    // Create instruction
    const reservationInstruction = new FXRPCollateralReservationInstruction({
        walletId: 0,
        value: lots,
        agentVaultId: agentIndex,
    });

    // Get encoded value
    const encoded = reservationInstruction.encode();
    console.log(`Raw encoded (with 0x): ${encoded}`);
    console.log(`Length: ${encoded.length} chars\n`);

    // Remove 0x prefix
    let memo = encoded.startsWith("0x") ? encoded.slice(2) : encoded;
    memo = memo.toUpperCase();
    console.log(`After removing 0x: ${memo}`);
    console.log(`Length: ${memo.length} chars`);
    console.log(`Starts with: ${memo.substring(0, 4)}\n`);

    // Check if it starts with 46
    if (memo.startsWith("46")) {
        console.log(`✅ Already starts with '46'`);
        // Ensure it's 62 chars
        if (memo.length < 62) {
            memo = memo.padEnd(62, "0");
        } else if (memo.length > 62) {
            memo = memo.slice(0, 62);
        }
        console.log(`Final memo: ${memo}`);
        console.log(`Final length: ${memo.length} chars\n`);
    } else {
        console.log(`⚠️  Does NOT start with '46'`);
        console.log(`   First 4 chars: ${memo.substring(0, 4)}`);
        console.log(`\n   This means we need to prepend '46'`);

        // Remove leading zeros
        const data = memo.replace(/^0+/, "");
        // Prepend 46 and pad to 60, then ensure total is 62
        memo = ("46" + data.padStart(60, "0")).slice(0, 62);
        console.log(`\n   After prepending '46': ${memo}`);
        console.log(`   Length: ${memo.length} chars\n`);
    }

    // Final validation
    console.log(`=== Final Memo ===`);
    console.log(`Memo: ${memo}`);
    console.log(`Length: ${memo.length} chars`);
    console.log(`Starts with: ${memo.substring(0, 2)}`);
    console.log(`Valid hex: ${/^[0-9A-F]{62}$/.test(memo) ? "✅ Yes" : "❌ No"}\n`);

    if (memo.length === 62 && memo.startsWith("46") && /^[0-9A-F]{62}$/.test(memo)) {
        console.log(`✅ Memo is CORRECT!`);
    } else {
        console.log(`❌ Memo is INCORRECT!`);
        console.log(`   Expected: 62 chars, starts with '46', valid hex`);
        console.log(
            `   Got: ${memo.length} chars, starts with '${memo.substring(0, 2)}', valid hex: ${/^[0-9A-F]{62}$/.test(memo)}`
        );
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
