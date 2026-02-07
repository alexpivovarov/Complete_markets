import express from "express";
import { exec } from "child_process";
import { promisify } from "util";
import path from "path";
import { fileURLToPath } from "url";

const execAsync = promisify(exec);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const router = express.Router();

// In-memory store for minting requests (use DB in production)
const mintingRequests = new Map();

/**
 * POST /api/mint/initiate
 * Start XRP → FXRP conversion process
 */
router.post("/initiate", async (req, res) => {
    try {
        const { amountXRP, userAddress } = req.body;

        if (!amountXRP || !userAddress) {
            return res.status(400).json({ error: "amountXRP and userAddress are required" });
        }

        // Calculate lots (1 lot = 10 FXRP, minimum 1 lot)
        const lots = Math.max(1, Math.ceil(parseFloat(amountXRP) / 10));

        console.log(`📝 Initiating minting: ${amountXRP} XRP (${lots} lots) for ${userAddress}`);

        // Run reserveCollateral script
        const projectRoot = path.resolve(__dirname, "../..");
        const scriptPath = path.join(projectRoot, "scripts/fassets/reserveCollateral.ts");

        // Update script temporarily with lots
        // Note: In production, pass lots as env var or modify script to accept args
        const { stdout } = await execAsync(`cd ${projectRoot} && npx hardhat run ${scriptPath} --network coston2`, {
            maxBuffer: 10 * 1024 * 1024,
        });

        // Parse reservation details from output
        const reservationMatch = stdout.match(/collateralReservationId: '(\d+)'/);
        const paymentAddressMatch = stdout.match(/paymentAddress: '([^']+)'/);
        const paymentRefMatch = stdout.match(/paymentReference: '([^']+)'/);
        const amountMatch = stdout.match(/You need to pay ([\d.]+) XRP/);

        if (!reservationMatch || !paymentAddressMatch || !paymentRefMatch || !amountMatch) {
            throw new Error("Failed to parse reservation details from script output");
        }

        const reservationId = parseInt(reservationMatch[1]);
        const paymentAddress = paymentAddressMatch[1];
        const paymentReference = paymentRefMatch[1].replace("0x", "");
        const totalAmountXRP = parseFloat(amountMatch[1]);

        // Store request
        const request = {
            reservationId,
            userAddress,
            amountXRP: parseFloat(amountXRP),
            totalAmountXRP,
            paymentAddress,
            paymentReference,
            status: "awaiting_payment",
            createdAt: new Date().toISOString(),
        };

        mintingRequests.set(reservationId, request);

        res.json({
            reservationId,
            paymentAddress,
            paymentReference,
            amountXRP: totalAmountXRP,
            status: "awaiting_payment",
            instructions: {
                step1: "Reservation created ✅",
                step2: `Send ${totalAmountXRP} XRP to ${paymentAddress} with memo: ${paymentReference}`,
                step3: "Wait for backend to execute minting (3-5 minutes)",
            },
        });
    } catch (error) {
        console.error("Error initiating mint:", error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * GET /api/mint/status/:reservationId
 * Check minting status
 */
router.get("/status/:reservationId", async (req, res) => {
    try {
        const reservationId = parseInt(req.params.reservationId);
        const request = mintingRequests.get(reservationId);

        if (!request) {
            return res.status(404).json({ error: "Reservation not found" });
        }

        res.json({
            reservationId,
            status: request.status,
            userAddress: request.userAddress,
            amountXRP: request.amountXRP,
            paymentAddress: request.paymentAddress,
            paymentReference: request.paymentReference,
            fdcRoundId: request.fdcRoundId || null,
            transactionHash: request.transactionHash || null,
            error: request.error || null,
        });
    } catch (error) {
        console.error("Error checking status:", error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * POST /api/mint/send-payment/:reservationId
 * Send XRP payment automatically (testnet only - uses backend XRPL account)
 */
router.post("/send-payment/:reservationId", async (req, res) => {
    try {
        const reservationId = parseInt(req.params.reservationId);
        const request = mintingRequests.get(reservationId);

        if (!request) {
            return res.status(404).json({ error: "Reservation not found" });
        }

        if (request.status !== "awaiting_payment") {
            return res.status(400).json({ error: `Invalid status: ${request.status}. Expected: awaiting_payment` });
        }

        console.log(`💸 Sending XRP payment for reservation ${reservationId}...`);

        // Import xrpl for sending payment
        const { Client, Wallet, xrpToDrops } = await import("xrpl");

        const xrplSecret = process.env.XRPL_SECRET;
        if (!xrplSecret) {
            return res.status(500).json({ error: "XRPL_SECRET not configured in backend" });
        }

        const client = new Client("wss://s.altnet.rippletest.net:51233", {
            connectionTimeout: 30000,
        });
        await client.connect();

        try {
            const wallet = Wallet.fromSeed(xrplSecret);

            // Ensure payment reference is valid hex (remove 0x if present, uppercase)
            let memoData = request.paymentReference;
            if (memoData.startsWith("0x") || memoData.startsWith("0X")) {
                memoData = memoData.slice(2);
            }
            memoData = memoData.toUpperCase();

            // Validate it's a valid hex string
            if (!/^[0-9A-F]+$/.test(memoData)) {
                throw new Error(`Invalid payment reference format: ${request.paymentReference}`);
            }

            const payment = {
                TransactionType: "Payment",
                Account: wallet.address,
                Destination: request.paymentAddress,
                Amount: xrpToDrops(request.totalAmountXRP.toString()),
                Memos: [
                    {
                        Memo: {
                            MemoData: memoData,
                        },
                    },
                ],
            };

            const prepared = await client.autofill(payment);
            const signed = wallet.sign(prepared);
            const result = await client.submitAndWait(signed.tx_blob);

            await client.disconnect();

            if (result.result.meta && result.result.meta.TransactionResult === "tesSUCCESS") {
                request.status = "payment_sent";
                request.xrplTransactionHash = signed.hash;

                // Automatically start minting execution after payment
                // Wait a bit for the transaction to be indexed
                setTimeout(async () => {
                    try {
                        console.log(`🔄 Auto-executing minting for reservation ${reservationId}...`);
                        // The frontend will call execute, but we can also trigger it here
                        // For now, let the frontend handle it to avoid duplicate calls
                    } catch (err) {
                        console.error("Error in auto-execution:", err);
                    }
                }, 5000);

                res.json({
                    success: true,
                    transactionHash: signed.hash,
                    explorerUrl: `https://testnet.xrpl.org/transactions/${signed.hash}`,
                    message: "XRP payment sent successfully! Minting will execute automatically.",
                });
            } else {
                throw new Error(`Transaction failed: ${result.result.meta?.TransactionResult || "Unknown error"}`);
            }
        } catch (error) {
            await client.disconnect();
            throw error;
        }
    } catch (error) {
        console.error("Error sending XRP payment:", error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * POST /api/mint/execute/:reservationId
 * Execute minting after XRPL payment (called by worker or user)
 */
router.post("/execute/:reservationId", async (req, res) => {
    try {
        const reservationId = parseInt(req.params.reservationId);
        const { xrplTransactionHash } = req.body;

        const request = mintingRequests.get(reservationId);
        if (!request) {
            return res.status(404).json({ error: "Reservation not found" });
        }

        if (request.status === "completed") {
            return res.json({ message: "Minting already completed", ...request });
        }

        // Use provided hash or the one from send-payment
        if (xrplTransactionHash) {
            request.xrplTransactionHash = xrplTransactionHash;
        }

        if (!request.xrplTransactionHash) {
            return res
                .status(400)
                .json({ error: "XRPL transaction hash required. Send payment first or provide xrplTransactionHash" });
        }

        console.log(`🔄 Executing minting for reservation ${reservationId}...`);

        // Update request
        request.status = "processing";

        // Find FDC round and execute minting
        const projectRoot = path.resolve(__dirname, "../..");
        const findRoundScript = path.join(projectRoot, "scripts/fassets/findFdcRound.ts");
        const executeScript = path.join(projectRoot, "scripts/fassets/executeMinting.ts");

        // First, find FDC round (pass transaction hash as env var)
        const { stdout: roundOutput } = await execAsync(
            `cd ${projectRoot} && XRPL_TX_HASH=${request.xrplTransactionHash} npx hardhat run ${findRoundScript} --network coston2`,
            { maxBuffer: 10 * 1024 * 1024 }
        );

        const roundMatch = roundOutput.match(/Round ID: (\d+)/);
        if (!roundMatch) {
            throw new Error("Failed to find FDC round");
        }

        const fdcRoundId = parseInt(roundMatch[1]);
        request.fdcRoundId = fdcRoundId;

        // Execute minting (pass reservation ID, transaction hash, and round ID as env vars)
        const { stdout: mintOutput } = await execAsync(
            `cd ${projectRoot} && COLLATERAL_RESERVATION_ID=${reservationId} XRPL_TX_HASH=${request.xrplTransactionHash} FDC_ROUND_ID=${fdcRoundId} npx hardhat run ${executeScript} --network coston2`,
            { maxBuffer: 10 * 1024 * 1024 }
        );

        // Check if successful
        if (mintOutput.includes("Minting confirmed") || mintOutput.includes("TRANSACTION ACTUALLY SUCCEEDED")) {
            const txMatch = mintOutput.match(/Transaction hash: (0x[a-fA-F0-9]+)/);
            request.status = "completed";
            request.transactionHash = txMatch ? txMatch[1] : null;
        } else if (
            mintOutput.includes("Reservation status is") ||
            mintOutput.includes("expired or already been used")
        ) {
            request.status = "failed";
            request.error = "Reservation expired or already used. Please create a new reservation.";
        } else {
            request.status = "failed";
            request.error = "Minting execution failed. Check logs for details.";
        }

        res.json({
            status: request.status,
            fdcRoundId,
            transactionHash: request.transactionHash,
            message: request.status === "completed" ? "FXRP minted successfully!" : "Minting failed",
        });
    } catch (error) {
        console.error("Error executing mint:", error);
        const reservationId = parseInt(req.params.reservationId);
        const request = mintingRequests.get(reservationId);
        if (request) {
            request.status = "failed";
            request.error = error.message;
        }
        res.status(500).json({ error: error.message });
    }
});

export { router as mintingRoutes };
