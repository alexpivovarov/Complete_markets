/**
 * Check Personal Account Status
 *
 * This script verifies:
 * 1. If the personal account exists for a given XRPL address
 * 2. If it has received any funds (FXRP or native)
 * 3. Recent transactions/events
 * 4. If the account is properly linked to the XRPL address
 *
 * Usage:
 * XRPL_ADDRESS=r... npx hardhat run scripts/smartAccounts/checkPersonalAccountStatus.ts --network coston2
 */

import { web3 } from "hardhat";
import { getPersonalAccount, getMasterController } from "../utils/smartAccounts";
import { fxrpTokenAddress } from "../completeMarkets/deploys";

// ABIs
const IERC20_ABI = [
    {
        constant: true,
        inputs: [{ name: "_owner", type: "address" }],
        name: "balanceOf",
        outputs: [{ name: "balance", type: "uint256" }],
        type: "function",
    },
];

const MASTER_CONTROLLER_ABI = [
    {
        constant: true,
        inputs: [{ name: "xrplAddress", type: "string" }],
        name: "getPersonalAccount",
        outputs: [{ name: "", type: "address" }],
        type: "function",
    },
    {
        constant: true,
        inputs: [{ name: "personalAccount", type: "address" }],
        name: "personalAccountToXrpl",
        outputs: [{ name: "", type: "string" }],
        type: "function",
    },
];

async function main() {
    console.log("\n=== Checking Personal Account Status ===\n");

    const XRPL_ADDRESS = process.env.XRPL_ADDRESS || "";
    if (!XRPL_ADDRESS) {
        throw new Error("XRPL_ADDRESS is required");
    }

    console.log(`XRPL Address: ${XRPL_ADDRESS}\n`);

    try {
        // Step 1: Get personal account address
        console.log("=== Step 1: Getting Personal Account ===\n");
        const personalAccount = await getPersonalAccount(XRPL_ADDRESS);
        console.log(`Personal Account: ${personalAccount}\n`);

        // Step 2: Verify reverse lookup
        console.log("=== Step 2: Verifying Reverse Lookup ===\n");
        const masterController = getMasterController();
        const reverseXrpl = await masterController.methods.personalAccountToXrpl(personalAccount).call();
        console.log(`Reverse XRPL Address: ${reverseXrpl}`);
        if (reverseXrpl.toLowerCase() === XRPL_ADDRESS.toLowerCase()) {
            console.log("✅ Personal account correctly linked to XRPL address\n");
        } else {
            console.log(`❌ WARNING: Reverse lookup mismatch!`);
            console.log(`   Expected: ${XRPL_ADDRESS}`);
            console.log(`   Got: ${reverseXrpl}\n`);
        }

        // Step 3: Check if account has been created (has code or has received funds)
        console.log("=== Step 3: Checking Account Creation ===\n");
        const code = await web3.eth.getCode(personalAccount);
        const hasCode = code !== "0x" && code !== "0x0";
        console.log(`Account Has Code: ${hasCode}`);
        if (hasCode) {
            console.log("✅ Personal account contract has been deployed\n");
        } else {
            console.log("⚠️  Personal account contract not yet deployed");
            console.log("   It will be created on first transaction\n");
        }

        // Step 4: Check native balance (C2FLR)
        console.log("=== Step 4: Checking Native Balance (C2FLR) ===\n");
        const nativeBalance = await web3.eth.getBalance(personalAccount);
        const nativeBalanceFormatted = Number(nativeBalance) / 1e18;
        console.log(`Native Balance: ${nativeBalance.toString()} wei (${nativeBalanceFormatted} C2FLR)`);
        if (BigInt(nativeBalance) > 0n) {
            console.log("✅ Personal account has received native tokens\n");
        } else {
            console.log("⚠️  Personal account has no native tokens");
            console.log("   It needs C2FLR for gas to execute instructions\n");
        }

        // Step 5: Check FXRP balance
        console.log("=== Step 5: Checking FXRP Balance ===\n");
        const fxrp = new web3.eth.Contract(IERC20_ABI, fxrpTokenAddress);
        const fxrpBalance = await fxrp.methods.balanceOf(personalAccount).call();
        const fxrpBalanceFormatted = Number(fxrpBalance) / 1e18;
        console.log(`FXRP Balance: ${fxrpBalance.toString()} wei (${fxrpBalanceFormatted} FXRP)`);
        if (BigInt(fxrpBalance) > 0n) {
            console.log("✅ Personal account has received FXRP\n");
        } else {
            console.log("⚠️  Personal account has no FXRP");
            console.log("   It needs FXRP to place bets\n");
        }

        // Step 6: Check recent transactions
        console.log("=== Step 6: Checking Recent Transactions ===\n");
        try {
            const currentBlock = await web3.eth.getBlockNumber();
            const blocksToCheck = 1000; // Last ~1000 blocks
            const startBlock = Math.max(0, currentBlock - blocksToCheck);

            console.log(`Scanning blocks ${startBlock} to ${currentBlock}...\n`);

            let txCount = 0;
            let foundTxs = false;

            for (let blockNum = currentBlock; blockNum >= startBlock && blockNum >= 0; blockNum--) {
                try {
                    const block = await web3.eth.getBlock(blockNum, true);
                    if (block && block.transactions) {
                        for (const tx of block.transactions) {
                            if (typeof tx === "object") {
                                // Check if transaction is TO the personal account
                                if (tx.to && tx.to.toLowerCase() === personalAccount.toLowerCase()) {
                                    txCount++;
                                    if (!foundTxs) {
                                        console.log(`Found transaction TO personal account:`);
                                        console.log(`  Block: ${blockNum}`);
                                        console.log(`  Hash: ${tx.hash}`);
                                        console.log(`  From: ${tx.from}`);
                                        console.log(`  Value: ${tx.value} wei`);
                                        foundTxs = true;
                                    }
                                }
                                // Check if transaction is FROM the personal account
                                if (tx.from && tx.from.toLowerCase() === personalAccount.toLowerCase()) {
                                    txCount++;
                                    if (!foundTxs) {
                                        console.log(`Found transaction FROM personal account:`);
                                        console.log(`  Block: ${blockNum}`);
                                        console.log(`  Hash: ${tx.hash}`);
                                        console.log(`  To: ${tx.to}`);
                                        console.log(`  Value: ${tx.value} wei`);
                                        foundTxs = true;
                                    }
                                }
                            }
                        }
                    }
                } catch (error: any) {
                    // Skip blocks that can't be read
                    continue;
                }
            }

            if (txCount > 0) {
                console.log(`\n✅ Found ${txCount} transaction(s) involving personal account\n`);
            } else {
                console.log("⚠️  No transactions found involving personal account\n");
            }
        } catch (error: any) {
            console.log(`⚠️  Could not scan transactions: ${error.message}\n`);
        }

        // Step 7: Check for recent events
        console.log("=== Step 7: Checking for Recent Events ===\n");
        try {
            const currentBlock = await web3.eth.getBlockNumber();
            const blocksToCheck = 1000;
            const startBlock = Math.max(0, currentBlock - blocksToCheck);

            // Check for CollateralReserved events (from AssetManager)
            const assetManagerAddress = "0x1000000000000000000000000000000000000003"; // AssetManager address on Coston2
            const assetManagerABI = [
                {
                    anonymous: false,
                    inputs: [
                        { indexed: true, name: "agentVault", type: "address" },
                        { indexed: false, name: "paymentReference", type: "bytes32" },
                        { indexed: false, name: "valueUBA", type: "uint256" },
                    ],
                    name: "CollateralReserved",
                    type: "event",
                },
            ];

            const assetManager = new web3.eth.Contract(assetManagerABI, assetManagerAddress);
            const events = await assetManager.getPastEvents("CollateralReserved", {
                fromBlock: startBlock,
                toBlock: "latest",
            });

            console.log(`Found ${events.length} CollateralReserved event(s) in last ${blocksToCheck} blocks`);
            if (events.length > 0) {
                console.log("\nRecent CollateralReserved events:");
                events.slice(0, 5).forEach((event, i) => {
                    console.log(`  ${i + 1}. Block: ${event.blockNumber}`);
                    console.log(`     Agent: ${event.returnValues.agentVault}`);
                    console.log(`     Payment Ref: ${event.returnValues.paymentReference}`);
                    console.log(`     Value: ${event.returnValues.valueUBA} UBA\n`);
                });
            } else {
                console.log("⚠️  No CollateralReserved events found\n");
            }
        } catch (error: any) {
            console.log(`⚠️  Could not check events: ${error.message}\n`);
        }

        // Summary
        console.log("=== Summary ===\n");
        const issues: string[] = [];
        const successes: string[] = [];

        if (reverseXrpl.toLowerCase() !== XRPL_ADDRESS.toLowerCase()) {
            issues.push("Personal account reverse lookup mismatch");
        } else {
            successes.push("Personal account correctly linked");
        }

        if (!hasCode) {
            issues.push("Personal account contract not yet deployed");
        } else {
            successes.push("Personal account contract deployed");
        }

        if (BigInt(nativeBalance) === 0n) {
            issues.push("No native tokens (C2FLR) - needed for gas");
        } else {
            successes.push(`Has ${nativeBalanceFormatted} C2FLR`);
        }

        if (BigInt(fxrpBalance) === 0n) {
            issues.push("No FXRP - needed for betting");
        } else {
            successes.push(`Has ${fxrpBalanceFormatted} FXRP`);
        }

        console.log("✅ Successes:");
        successes.forEach((s) => console.log(`   - ${s}`));
        console.log("");

        if (issues.length > 0) {
            console.log("⚠️  Issues:");
            issues.forEach((i) => console.log(`   - ${i}`));
        } else {
            console.log("✅ No issues found!");
        }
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
