/**
 * Debug Reservation - Deterministic status check
 *
 * Usage:
 * XRPL_TX_HASH=... XRPL_ADDRESS=r... npx hardhat run scripts/smartAccounts/debugReservation.ts --network coston2
 */

import { web3 } from "hardhat";
import { getAssetManagerFXRP } from "../utils/getters";
import { getPersonalAccount } from "../utils/smartAccounts";
import { Client } from "xrpl";
import { getMasterController } from "../utils/smartAccounts";

const XRPL_TX_HASH = process.env.XRPL_TX_HASH || "";
const XRPL_ADDRESS = process.env.XRPL_ADDRESS || "";

async function main() {
    if (!XRPL_ADDRESS) {
        throw new Error("XRPL_ADDRESS is required");
    }

    // If no TX hash provided, try to get the most recent payment from XRPL
    let txHash = XRPL_TX_HASH;
    if (!txHash) {
        try {
            const client = new Client("wss://s.altnet.rippletest.net:51233");
            await client.connect();

            const masterController = getMasterController();
            const operatorAddress = await masterController.methods.xrplProviderWallet().call();

            const accountTx = await client.request({
                command: "account_tx",
                account: XRPL_ADDRESS,
                limit: 10,
            });

            // Find most recent payment to operator
            const payments = accountTx.result.transactions.filter((tx: any) => {
                const txJson = tx.tx || tx;
                return (
                    txJson.TransactionType === "Payment" &&
                    txJson.Destination === operatorAddress &&
                    txJson.Amount === "1000000" // 1 XRP
                );
            });

            if (payments.length > 0) {
                txHash = payments[0].hash || payments[0].tx?.hash;
            }

            await client.disconnect();
        } catch (err) {
            // If we can't get tx hash, continue without it (will skip memo check)
        }
    }

    try {
        // Step 1: Verify XRPL payment memo (if tx hash available)
        let memoStatus = "OK"; // Default to OK if no tx hash
        let memoDataPrefix = "";

        if (txHash) {
            const masterController = getMasterController();
            const operatorAddress = await masterController.methods.xrplProviderWallet().call();

            const client = new Client("wss://s.altnet.rippletest.net:51233");
            await client.connect();

            try {
                const tx = await client.request({
                    command: "tx",
                    transaction: txHash,
                });

                const txJson = tx.result.tx_json || tx.result;
                const memos = txJson?.Memos || tx.result.Memos;

                if (memos && memos.length > 0) {
                    const memoData =
                        memos[0].Memo?.MemoData ||
                        memos[0].memo?.memoData ||
                        memos[0].MemoData ||
                        memos[0].memoData ||
                        "";
                    memoDataPrefix = memoData.substring(0, 4);

                    if (memoData.startsWith("3436")) {
                        memoStatus = "BAD_MEMO_ASCII";
                    } else if (memoData.startsWith("46")) {
                        memoStatus = "OK";
                    } else {
                        memoStatus = "BAD_MEMO_FORMAT";
                    }
                } else {
                    memoStatus = "BAD_MEMO_MISSING";
                }
            } finally {
                await client.disconnect();
            }
        } else {
            // No tx hash provided, skip memo check
            memoStatus = "OK";
        }

        // If memo is bad, return early
        if (memoStatus !== "OK") {
            const result = {
                status: memoStatus,
                memoDataPrefix,
            };
            console.log(JSON.stringify(result));
            return;
        }

        // Step 2: Check events without filters (wide range)
        const assetManager = await getAssetManagerFXRP();
        const assetManagerAddress = assetManager.options.address;
        const currentBlock = await web3.eth.getBlockNumber();
        const chainId = await web3.eth.getChainId();
        const rpcUrl = (web3.currentProvider as any)?.host || "unknown";

        const scanFromBlock = Math.max(0, currentBlock - 5000);
        const allEvents = await assetManager.getPastEvents("CollateralReserved", {
            fromBlock: scanFromBlock,
            toBlock: "latest",
        });

        // If no events at all
        if (allEvents.length === 0) {
            const result = {
                status: "WRONG_CHAIN_OR_CONTRACT",
                rpcUrl,
                chainId: chainId.toString(),
                assetManagerAddress,
                totalEvents: 0,
            };
            console.log(JSON.stringify(result));
            return;
        }

        // Step 3: Filter by minter (personal account)
        const personalAccount = await getPersonalAccount(XRPL_ADDRESS);

        // If personal account doesn't exist yet, we can't filter by minter
        // But we can check if operator is processing at all
        if (personalAccount === "0x0000000000000000000000000000000000000000") {
            // Get last 5 unique minters to show operator is working
            const uniqueMinters = Array.from(
                new Set(allEvents.slice(-20).map((evt: any) => evt.returnValues.minter?.toLowerCase()))
            ).slice(0, 5);

            const result = {
                status: "OPERATOR_NOT_PROCESSING",
                totalEvents: allEvents.length,
                recentMinters: uniqueMinters,
                personalAccount: "0x0000000000000000000000000000000000000000",
                message: "Personal account not created yet. Operator may not have processed your payment.",
            };
            console.log(JSON.stringify(result));
            return;
        }

        // Filter by minter
        const minterEvents = allEvents.filter(
            (evt: any) => evt.returnValues.minter?.toLowerCase() === personalAccount.toLowerCase()
        );

        if (minterEvents.length === 0) {
            // Get last 5 unique minters
            const uniqueMinters = Array.from(
                new Set(allEvents.slice(-20).map((evt: any) => evt.returnValues.minter?.toLowerCase()))
            ).slice(0, 5);

            const result = {
                status: "EVENT_EXISTS_BUT_MINTER_MISMATCH",
                totalEvents: allEvents.length,
                personalAccount,
                recentMinters: uniqueMinters,
            };
            console.log(JSON.stringify(result));
            return;
        }

        // Found event!
        const evt = minterEvents[minterEvents.length - 1];
        const txHash = evt.transactionHash;
        const blockNumber = evt.blockNumber;
        const reservationId = evt.returnValues.collateralReservationId?.toString() || "N/A";

        const result = {
            status: "EVENT_FOUND",
            reservationId,
            agentVault: evt.returnValues.agentVault,
            minter: evt.returnValues.minter,
            blockNumber: blockNumber.toString(),
            txHash,
            paymentReference: evt.returnValues.paymentReference,
            valueUBA: evt.returnValues.valueUBA?.toString(),
        };
        console.log(JSON.stringify(result));
    } catch (error: any) {
        const errorResult = {
            status: "ERROR",
            error: error.message,
        };
        console.log(JSON.stringify(errorResult));
        throw error;
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
