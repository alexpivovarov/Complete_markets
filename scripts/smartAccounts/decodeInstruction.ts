/**
 * Decode Custom Instruction
 *
 * Decodes a registered custom instruction to verify it's encoded correctly.
 * This helps debug "unexecuted ALL produced contract error" issues.
 *
 * Usage:
 * INSTRUCTION_HASH=0x... npx hardhat run scripts/smartAccounts/decodeInstruction.ts --network coston2
 */

import { web3 } from "hardhat";
import { getMasterController } from "../utils/smartAccounts";
import { completeMarketsAddress, fxrpTokenAddress } from "../completeMarkets/deploys";

// Environment variables
const INSTRUCTION_HASH = process.env.INSTRUCTION_HASH || "";

async function main() {
    console.log("\n=== Decoding Custom Instruction ===\n");

    if (!INSTRUCTION_HASH) {
        throw new Error("INSTRUCTION_HASH is required (can be hex with or without 0x)");
    }

    try {
        const masterController = getMasterController();

        // Convert hash to BigInt (handle both 0x and hex formats)
        let hashValue = INSTRUCTION_HASH;
        if (hashValue.startsWith("0x") || hashValue.startsWith("0X")) {
            hashValue = hashValue.slice(2);
        }
        // If it starts with "99", remove it (that's the memo prefix)
        if (hashValue.startsWith("99")) {
            hashValue = hashValue.slice(2);
        }

        const callHash = BigInt("0x" + hashValue);

        console.log(`Instruction Hash: ${callHash.toString(16)}\n`);

        // Get the registered instruction
        // Try to read instruction steps directly (the contract stores them in a mapping)
        let instructionLength = 0;
        const maxSteps = 10; // Reasonable max for custom instructions

        // Try to find all steps by reading until we hit an empty one
        for (let i = 0; i < maxSteps; i++) {
            try {
                const instruction = await masterController.methods.customInstructions(callHash.toString(), i).call();
                if (
                    instruction &&
                    instruction.targetContract &&
                    instruction.targetContract !== "0x0000000000000000000000000000000000000000"
                ) {
                    instructionLength = i + 1;
                } else {
                    break;
                }
            } catch (error: any) {
                // If we can't read step 0, instruction doesn't exist
                if (i === 0) {
                    console.log("❌ ERROR: Instruction not found! Make sure the hash is correct.\n");
                    console.log(`   Error: ${error.message}\n`);
                    return;
                }
                break;
            }
        }

        console.log(`Instruction Length: ${instructionLength} steps\n`);

        if (instructionLength === 0) {
            console.log("❌ ERROR: Instruction not found! Make sure the hash is correct.\n");
            return;
        }

        // Decode each step
        for (let i = 0; i < instructionLength; i++) {
            const instruction = await masterController.methods.customInstructions(callHash.toString(), i).call();

            console.log(`=== Step ${i + 1} ===`);
            console.log(`Target Contract: ${instruction.targetContract}`);
            console.log(`Value: ${instruction.value} wei (${Number(instruction.value) / 1e18} C2FLR)`);
            console.log(`Data: ${instruction.data}`);
            console.log(`Data Length: ${instruction.data.length / 2 - 1} bytes\n`);

            // Try to decode if it's a known contract
            if (instruction.targetContract.toLowerCase() === fxrpTokenAddress.toLowerCase()) {
                console.log("   → This is an FXRP token call");
                // Check function selector (first 4 bytes = 8 hex chars)
                const selector = instruction.data.slice(0, 10); // 0x + 8 chars
                if (selector === "0x095ea7b3") {
                    console.log("   → Function: approve(address,uint256)");
                    // Decode parameters: address spender, uint256 amount
                    const spender = "0x" + instruction.data.slice(34, 74); // Skip 0x and selector (10 chars)
                    const amount = BigInt(instruction.data.slice(74, 138));
                    console.log(`   → Spender: ${spender}`);
                    console.log(`   → Amount: ${amount.toString()} wei (${Number(amount) / 1e18} FXRP)`);
                    if (spender.toLowerCase() === completeMarketsAddress.toLowerCase()) {
                        console.log("   ✅ Spender is CompleteMarkets contract (correct)");
                    } else {
                        console.log(`   ❌ Spender should be ${completeMarketsAddress}`);
                    }
                }
            } else if (instruction.targetContract.toLowerCase() === completeMarketsAddress.toLowerCase()) {
                console.log("   → This is a CompleteMarkets contract call");
                // Check function selector
                const selector = instruction.data.slice(0, 10);
                if (selector === "0x" + web3.utils.keccak256("placeBet(uint256,bool,uint256)").slice(0, 10)) {
                    console.log("   → Function: placeBet(uint256,bool,uint256)");
                    // Decode: uint256 marketId, bool isYes, uint256 collateralAmount
                    const marketId = BigInt(instruction.data.slice(34, 66));
                    const isYes = instruction.data.slice(66, 68) === "01";
                    const collateralAmount = BigInt(instruction.data.slice(98, 130));
                    console.log(`   → Market ID: ${marketId.toString()}`);
                    console.log(`   → Is Yes: ${isYes}`);
                    console.log(
                        `   → Collateral: ${collateralAmount.toString()} wei (${Number(collateralAmount) / 1e18} FXRP)`
                    );
                } else {
                    console.log(`   → Unknown function selector: ${selector}`);
                }
            }
            console.log("");
        }

        console.log("=== Verification ===");
        console.log("✅ Instruction decoded successfully");
        console.log("   Check that:");
        console.log("   1. Step 1 approves FXRP to CompleteMarkets");
        console.log("   2. Step 2 calls placeBet with correct parameters");
        console.log("   3. Amounts match what you expect");
    } catch (error: any) {
        console.error("❌ Error:", error.message);
        if (error.message.includes("revert") || error.message.includes("execution reverted")) {
            console.log("\n💡 Tip: The instruction might not be registered yet, or the hash is incorrect.");
        }
        throw error;
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
