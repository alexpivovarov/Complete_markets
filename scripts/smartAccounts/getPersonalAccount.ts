/**
 * Get personal account address for an XRPL address
 * Usage: XRPL_ADDRESS=r... npx hardhat run scripts/smartAccounts/getPersonalAccount.ts --network coston2
 */

import { getPersonalAccount, checkPersonalAccount } from "../utils/smartAccounts";

async function main() {
    const xrplAddress = process.env.XRPL_ADDRESS;

    if (!xrplAddress) {
        throw new Error("XRPL_ADDRESS is required");
    }

    console.log(`XRPL Address: ${xrplAddress}`);

    const personalAccount = await getPersonalAccount(xrplAddress);
    console.log(`Personal Account: ${personalAccount}`);

    if (personalAccount === "0x0000000000000000000000000000000000000000") {
        console.log("\n⚠️  Personal account not created yet.");
        console.log(
            "   It will be created automatically when you send your first XRPL payment with a smart account instruction."
        );
    } else {
        const status = await checkPersonalAccount(xrplAddress);
        console.log(`\n💰 Account Status:`);
        console.log(`   FXRP Balance: ${status.fxrpBalance.toString()} wei`);
        console.log(`   Native Balance: ${status.nativeBalance.toString()} wei`);
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
