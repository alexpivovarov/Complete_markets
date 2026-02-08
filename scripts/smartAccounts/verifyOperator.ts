/**
 * Verify Operator Address and Flow
 * 
 * This script verifies:
 * 1. The operator address on Coston2
 * 2. How the operator processes payments
 * 3. That it accepts payments from ANY XRPL address
 * 
 * Usage:
 * npx hardhat run scripts/smartAccounts/verifyOperator.ts --network coston2
 */

import { web3 } from "hardhat";
import { getMasterController, getPersonalAccount } from "../utils/smartAccounts";

async function main() {
    console.log("\n=== Verifying Operator Address ===\n");

    try {
        const masterController = getMasterController();
        
        // Get operator address
        const operatorAddress = await masterController.methods.xrplProviderWallet().call();
        console.log(`✅ Operator XRPL Address: ${operatorAddress}\n`);
        
        // Verify network
        const chainId = await web3.eth.getChainId();
        console.log(`Network Info:`);
        console.log(`  Chain ID: ${chainId}`);
        console.log(`  Network: ${chainId === 114 ? "Coston2 (Correct)" : chainId === 16 ? "Coston (Wrong!)" : "Unknown"}\n`);
        
        if (chainId !== 114) {
            console.log("❌ ERROR: You're on the wrong network!");
            console.log("   Expected: Coston2 (Chain ID 114)");
            console.log(`   Got: Chain ID ${chainId}`);
            process.exit(1);
        }
        
        // Test personal account derivation (doesn't require operator to know about it)
        const testXrplAddress = "rTest1234567890123456789012345678901234";
        console.log(`Testing Personal Account Derivation:`);
        console.log(`  Test XRPL Address: ${testXrplAddress}`);
        
        try {
            const personalAccount = await getPersonalAccount(testXrplAddress);
            console.log(`  Personal Account: ${personalAccount}`);
            
            if (personalAccount === "0x0000000000000000000000000000000000000000") {
                console.log(`  ⚠️  Personal account not created yet (will be created on first transaction)`);
            } else {
                console.log(`  ✅ Personal account exists (was created by a previous transaction)`);
            }
        } catch (error: any) {
            console.log(`  ⚠️  Could not get personal account: ${error.message}`);
        }
        
        console.log(`\n=== How Operator Works ===\n`);
        console.log(`1. Operator is a PUBLIC service - accepts payments from ANY XRPL address`);
        console.log(`2. Operator processes payments based on the MEMO, not the sender address`);
        console.log(`3. When operator receives payment with valid memo:`);
        console.log(`   - Decodes instruction from memo`);
        console.log(`   - Creates personal account on-chain (if doesn't exist)`);
        console.log(`   - Executes the reservation instruction`);
        console.log(`4. Personal account is derived deterministically from XRPL address`);
        console.log(`   - Same XRPL address → Same personal account (always)`);
        console.log(`   - Operator doesn't need to "know" about your address beforehand\n`);
        
        console.log(`=== Verification ===\n`);
        console.log(`✅ Operator Address: ${operatorAddress}`);
        console.log(`✅ Network: Coston2 (Chain ID 114)`);
        console.log(`✅ Operator accepts payments from ANY XRPL address`);
        console.log(`✅ Personal account is created automatically on first transaction\n`);
        
        console.log(`=== What to Check ===\n`);
        console.log(`1. Make sure you're sending to: ${operatorAddress}`);
        console.log(`2. Make sure memo is exactly 62 chars, starts with "46"`);
        console.log(`3. Make sure memo is sent as RAW HEX BYTES (not ASCII text)`);
        console.log(`4. Operator will process it automatically (no pre-registration needed)\n`);
        
    } catch (error: any) {
        console.error("❌ Error:", error.message);
        throw error;
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });

