/**
 * Check Payment Status
 *
 * Checks if an XRPL payment was received by checking:
 * 1. Personal account FXRP balance (if minting was needed)
 * 2. Personal account Yes/No token balance (if betting payment was sent)
 *
 * Usage:
 * XRPL_ADDRESS=r... npx hardhat run scripts/smartAccounts/checkPaymentStatus.ts --network coston2
 */

import { web3 } from "hardhat";
import { getPersonalAccount, checkPersonalAccount } from "../utils/smartAccounts";
import { completeMarketsAddress, fxrpTokenAddress } from "../completeMarkets/deploys";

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

const COMPLETE_MARKETS_ABI = [
    {
        constant: true,
        inputs: [
            { name: "account", type: "address" },
            { name: "marketId", type: "uint256" },
        ],
        name: "yesShares",
        outputs: [{ name: "", type: "uint256" }],
        type: "function",
    },
    {
        constant: true,
        inputs: [
            { name: "account", type: "address" },
            { name: "marketId", type: "uint256" },
        ],
        name: "noShares",
        outputs: [{ name: "", type: "uint256" }],
        type: "function",
    },
];

// Environment variables
const XRPL_ADDRESS = process.env.XRPL_ADDRESS || "";

async function main() {
    console.log("\n=== Checking Payment Status ===\n");
    console.log(`XRPL Address: ${XRPL_ADDRESS}\n`);

    if (!XRPL_ADDRESS) {
        throw new Error("XRPL_ADDRESS is required");
    }

    try {
        // Get personal account
        const personalAccount = await getPersonalAccount(XRPL_ADDRESS);
        console.log(`Personal Account: ${personalAccount}\n`);

        // Check if personal account exists
        if (personalAccount === "0x0000000000000000000000000000000000000000") {
            console.log("⚠️ Personal account not created yet!");
            console.log("   The personal account is created automatically on the first smart account transaction.");
            console.log("   Make sure you sent Step 1 payment (1 XRP to operator with reservation memo).\n");

            const result = {
                hasPayment: false,
                personalAccount: personalAccount,
                fxrpBalance: "0",
                yesShares: "0",
                noShares: "0",
                message: "Personal account not created yet. Make sure Step 1 payment was sent correctly.",
            };

            console.log("\n=== Payment Status ===\n");
            console.log(JSON.stringify(result));
            return;
        }

        // Check FXRP balance
        const accountStatus = await checkPersonalAccount(XRPL_ADDRESS);
        const fxrpBalance = accountStatus.fxrpBalance;

        console.log(`FXRP Balance: ${fxrpBalance.toString()}\n`);

        // Check Yes/No token balances for market 0 (Bitcoin 120k)
        const completeMarkets = new web3.eth.Contract(COMPLETE_MARKETS_ABI, completeMarketsAddress);
        const yesShares = await completeMarkets.methods.yesShares(personalAccount, 0).call();
        const noShares = await completeMarkets.methods.noShares(personalAccount, 0).call();

        console.log(`Yes Shares (Market 0): ${yesShares.toString()}`);
        console.log(`No Shares (Market 0): ${noShares.toString()}\n`);

        // Determine if payment was received
        const hasFXRP = fxrpBalance > 0n;
        const hasTokens = BigInt(yesShares) > 0n || BigInt(noShares) > 0n;

        const result = {
            hasPayment: hasFXRP || hasTokens,
            personalAccount,
            fxrpBalance: fxrpBalance.toString(),
            yesShares: yesShares.toString(),
            noShares: noShares.toString(),
            message:
                hasFXRP || hasTokens
                    ? "Payment detected! FXRP or tokens found in personal account."
                    : "No payment detected yet. Make sure you sent the XRPL payment with the correct memo.",
        };

        console.log("\n=== Payment Status ===\n");
        console.log(JSON.stringify(result));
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
