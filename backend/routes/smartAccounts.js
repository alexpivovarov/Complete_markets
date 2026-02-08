import express from "express";
import { exec } from "child_process";
import { promisify } from "util";
import path from "path";
import { fileURLToPath } from "url";

const execAsync = promisify(exec);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const router = express.Router();

// In-memory store for smart account operations (use DB in production)
const smartAccountOperations = new Map();

/**
 * POST /api/smart-accounts/register-betting
 * Register a custom instruction for betting via smart account
 */
router.post("/register-betting", async (req, res) => {
    try {
        const { marketId, isYes, collateralAmount } = req.body;

        console.log("📝 Received betting request:", { marketId, isYes, collateralAmount, body: req.body });

        // Validate parameters
        if (marketId === undefined || marketId === null) {
            return res.status(400).json({ error: "marketId is required" });
        }
        if (isYes === undefined || isYes === null) {
            return res.status(400).json({ error: "isYes is required" });
        }
        if (!collateralAmount || collateralAmount === "0" || collateralAmount === 0) {
            return res.status(400).json({ error: "collateralAmount is required and must be > 0" });
        }

        console.log(
            `📝 Registering betting instruction: Market ${marketId}, ${isYes ? "Yes" : "No"}, ${collateralAmount} wei`
        );

        const projectRoot = path.resolve(__dirname, "../..");
        const scriptPath = path.join(projectRoot, "scripts/smartAccounts/registerBettingInstruction.ts");

        // Run script to register instruction
        // Ensure collateralAmount is treated as a string to preserve large numbers
        const { stdout, stderr } = await execAsync(
            `cd ${projectRoot} && MARKET_ID=${marketId} IS_YES=${isYes} COLLATERAL_AMOUNT="${collateralAmount}" npx hardhat run ${scriptPath} --network coston2`,
            { maxBuffer: 10 * 1024 * 1024 }
        );

        // Log output for debugging
        console.log("Script stdout:", stdout);
        if (stderr) {
            console.log("Script stderr:", stderr);
        }

        // Parse memo from output - try multiple patterns
        let memoMatch = stdout.match(/Final XRPL Memo: ([0-9a-fA-F]+)/);
        if (!memoMatch) {
            memoMatch = stdout.match(/Memo: ([0-9a-fA-F]+)/);
        }
        if (!memoMatch) {
            // Try to find any hex string that looks like a memo
            memoMatch = stdout.match(/(99[0-9a-fA-F]{60})/);
        }
        if (!memoMatch) {
            console.error("Full script output:", stdout);
            throw new Error("Failed to parse instruction memo from script output. Check backend logs for details.");
        }

        const operationId = Date.now().toString();
        smartAccountOperations.set(operationId, {
            type: "register-betting",
            marketId,
            isYes,
            collateralAmount,
            memo: memoMatch[1],
            status: "registered",
            createdAt: new Date().toISOString(),
        });

        res.json({
            operationId,
            memo: memoMatch[1],
        });
    } catch (error) {
        console.error("Error registering betting instruction:", error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * POST /api/smart-accounts/bet-prepare
 * Prepares the betting flow: checks account, registers instruction, provides payment details
 * User must send their own XRPL payments via Xaman wallet
 */
router.post("/bet-prepare", async (req, res) => {
    try {
        const { marketId, isYes, collateralAmount, xrplAddress } = req.body;

        console.log("🎲 Preparing betting flow:", { marketId, isYes, collateralAmount, xrplAddress });

        // Validate parameters
        if (marketId === undefined || marketId === null) {
            return res.status(400).json({ error: "marketId is required" });
        }
        if (isYes === undefined || isYes === null) {
            return res.status(400).json({ error: "isYes is required" });
        }
        if (!collateralAmount || collateralAmount === "0" || collateralAmount === 0) {
            return res.status(400).json({ error: "collateralAmount is required and must be > 0" });
        }
        if (!xrplAddress) {
            return res.status(400).json({ error: "xrplAddress is required" });
        }

        const projectRoot = path.resolve(__dirname, "../..");
        const scriptPath = path.join(projectRoot, "scripts/smartAccounts/prepareBetFlow.ts");

        // Run script to prepare betting (check account, register instruction, get payment details)
        const { stdout, stderr } = await execAsync(
            `cd ${projectRoot} && MARKET_ID=${marketId} IS_YES=${isYes} COLLATERAL_AMOUNT="${collateralAmount}" XRPL_ADDRESS="${xrplAddress}" npx hardhat run ${scriptPath} --network coston2`,
            { maxBuffer: 10 * 1024 * 1024 }
        );

        console.log("Script stdout:", stdout);
        if (stderr) {
            console.log("Script stderr:", stderr);
        }

        // Parse JSON result from script output
        const jsonMatch = stdout.match(/\{[\s\S]*"needsMint"[\s\S]*\}/);
        if (!jsonMatch) {
            console.error("Full script output:", stdout);
            throw new Error("Failed to parse result from script. Check backend logs for details.");
        }

        const result = JSON.parse(jsonMatch[0]);

        return res.status(200).json({
            needsMint: result.needsMint,
            personalAccount: result.personalAccount,
            bettingMemo: result.bettingMemo,
            operatorAddress: result.operatorAddress,
            mintingInstructions: result.needsMint
                ? {
                      reservationMemo: result.reservationMemo,
                      reservationOperatorAddress: result.reservationOperatorAddress,
                      agentVault: result.agentVault,
                      startBlock: result.startBlock,
                      // User will need to wait for reservation event, then send mint payment
                  }
                : null,
        });
    } catch (error) {
        console.error("❌ Error preparing betting flow:", error);
        return res.status(500).json({
            error: error.message || "Failed to prepare betting flow",
        });
    }
});

/**
 * POST /api/smart-accounts/wait-reservation
 * Wait for CollateralReserved event after user sends reservation payment
 * Returns paymentReference and agent address for Step 2
 */
router.post("/wait-reservation", async (req, res) => {
    try {
        const { xrplAddress, agentVault, startBlock } = req.body;

        if (!xrplAddress || !agentVault || !startBlock) {
            return res.status(400).json({
                error: "xrplAddress, agentVault, and startBlock are required",
            });
        }

        console.log(`[Wait-Reservation] Request received:`, {
            xrplAddress,
            agentVault,
            startBlock,
        });

        const projectRoot = path.resolve(__dirname, "../..");
        const scriptPath = path.join(projectRoot, "scripts/smartAccounts/waitForReservation.ts");

        // Run script to wait for reservation event
        const { stdout, stderr } = await execAsync(
            `cd ${projectRoot} && XRPL_ADDRESS="${xrplAddress}" AGENT_VAULT="${agentVault}" START_BLOCK=${startBlock} npx hardhat run ${scriptPath} --network coston2`,
            { maxBuffer: 10 * 1024 * 1024, timeout: 900000 } // 15 minute timeout
        );

        console.log("[Wait-Reservation] Script stdout:", stdout);
        if (stderr) {
            console.log("[Wait-Reservation] Script stderr:", stderr);
        }

        // Parse JSON result from script output
        const jsonMatch = stdout.match(/\{[\s\S]*"success"[\s\S]*\}/);
        if (!jsonMatch) {
            console.error("[Wait-Reservation] Full script output:", stdout);

            // Try to run diagnosis
            try {
                const diagnosePath = path.join(projectRoot, "scripts/smartAccounts/diagnoseReservation.ts");
                const { stdout: diagnoseOutput } = await execAsync(
                    `cd ${projectRoot} && XRPL_ADDRESS="${xrplAddress}" AGENT_VAULT="${agentVault}" START_BLOCK=${startBlock} npx hardhat run ${diagnosePath} --network coston2`,
                    { maxBuffer: 10 * 1024 * 1024, timeout: 60000 }
                );
                console.log("[Wait-Reservation] Diagnosis output:", diagnoseOutput);
            } catch (diagnoseErr) {
                console.error("[Wait-Reservation] Diagnosis failed:", diagnoseErr.message);
            }

            return res.status(200).json({
                success: false,
                reservationConfirmed: false,
                message: "Could not determine reservation status. Check backend logs.",
                rawOutput: stdout.substring(0, 1000), // First 1000 chars for debugging
            });
        }

        const result = JSON.parse(jsonMatch[0]);
        console.log("[Wait-Reservation] Result:", result);
        return res.status(200).json(result);
    } catch (error) {
        console.error("❌ Error waiting for reservation:", error);
        return res.status(500).json({
            success: false,
            reservationConfirmed: false,
            error: error.message || "Failed to wait for reservation event",
        });
    }
});

/**
 * POST /api/smart-accounts/diagnose-reservation
 * Run comprehensive diagnosis of reservation issues
 */
router.post("/diagnose-reservation", async (req, res) => {
    try {
        const { xrplAddress, agentVault, startBlock } = req.body;

        if (!xrplAddress || !agentVault || !startBlock) {
            return res.status(400).json({
                error: "xrplAddress, agentVault, and startBlock are required",
            });
        }

        const projectRoot = path.resolve(__dirname, "../..");
        const scriptPath = path.join(projectRoot, "scripts/smartAccounts/diagnoseReservation.ts");

        const { stdout, stderr } = await execAsync(
            `cd ${projectRoot} && XRPL_ADDRESS="${xrplAddress}" AGENT_VAULT="${agentVault}" START_BLOCK=${startBlock} npx hardhat run ${scriptPath} --network coston2`,
            { maxBuffer: 10 * 1024 * 1024, timeout: 60000 }
        );

        console.log("Diagnosis stdout:", stdout);
        if (stderr) {
            console.log("Diagnosis stderr:", stderr);
        }

        return res.status(200).json({
            success: true,
            output: stdout,
            errors: stderr || null,
        });
    } catch (error) {
        console.error("❌ Error running diagnosis:", error);
        return res.status(500).json({
            success: false,
            error: error.message || "Failed to run diagnosis",
        });
    }
});

/**
 * POST /api/smart-accounts/test-instruction
 * Test betting instruction execution to debug issues
 */
router.post("/test-instruction", async (req, res) => {
    try {
        const { xrplAddress, marketId, isYes, collateralAmount } = req.body;

        if (!xrplAddress || marketId === undefined || isYes === undefined || !collateralAmount) {
            return res.status(400).json({
                error: "xrplAddress, marketId, isYes, and collateralAmount are required",
            });
        }

        const projectRoot = path.resolve(__dirname, "../..");
        const scriptPath = path.join(projectRoot, "scripts/smartAccounts/testBettingInstruction.ts");

        const { stdout, stderr } = await execAsync(
            `cd ${projectRoot} && XRPL_ADDRESS="${xrplAddress}" MARKET_ID=${marketId} IS_YES=${isYes} COLLATERAL_AMOUNT="${collateralAmount}" npx hardhat run ${scriptPath} --network coston2`,
            { maxBuffer: 10 * 1024 * 1024 }
        );

        console.log("Test script stdout:", stdout);
        if (stderr) {
            console.log("Test script stderr:", stderr);
        }

        // Return the full output for debugging
        return res.status(200).json({
            success: true,
            output: stdout,
            errors: stderr || null,
        });
    } catch (error) {
        console.error("❌ Error testing instruction:", error);
        return res.status(500).json({
            success: false,
            error: error.message || "Failed to test instruction",
        });
    }
});

/**
 * POST /api/smart-accounts/diagnose
 * Comprehensive diagnosis of smart account status
 */
router.post("/diagnose", async (req, res) => {
    try {
        const { xrplAddress, xrplTxHash } = req.body;

        if (!xrplAddress) {
            return res.status(400).json({
                error: "xrplAddress is required",
            });
        }

        const projectRoot = path.resolve(__dirname, "../..");
        const scriptPath = path.join(projectRoot, "scripts/smartAccounts/diagnoseSmartAccount.ts");

        let command = `cd ${projectRoot} && XRPL_ADDRESS="${xrplAddress}"`;
        if (xrplTxHash) {
            command += ` XRPL_TX_HASH="${xrplTxHash}"`;
        }
        command += ` npx hardhat run ${scriptPath} --network coston2`;

        const { stdout, stderr } = await execAsync(command, { maxBuffer: 10 * 1024 * 1024 });

        console.log("Diagnosis script stdout:", stdout);
        if (stderr) {
            console.log("Diagnosis script stderr:", stderr);
        }

        return res.status(200).json({
            success: true,
            output: stdout,
            errors: stderr || null,
        });
    } catch (error) {
        console.error("❌ Error diagnosing smart account:", error);
        return res.status(500).json({
            success: false,
            error: error.message || "Failed to diagnose smart account",
        });
    }
});

/**
 * POST /api/smart-accounts/decode-instruction
 * Decode a custom instruction to verify encoding
 */
router.post("/decode-instruction", async (req, res) => {
    try {
        const { instructionHash } = req.body;

        if (!instructionHash) {
            return res.status(400).json({
                error: "instructionHash is required",
            });
        }

        const projectRoot = path.resolve(__dirname, "../..");
        const scriptPath = path.join(projectRoot, "scripts/smartAccounts/decodeInstruction.ts");

        const { stdout, stderr } = await execAsync(
            `cd ${projectRoot} && INSTRUCTION_HASH="${instructionHash}" npx hardhat run ${scriptPath} --network coston2`,
            { maxBuffer: 10 * 1024 * 1024 }
        );

        console.log("Decode script stdout:", stdout);
        if (stderr) {
            console.log("Decode script stderr:", stderr);
        }

        return res.status(200).json({
            success: true,
            output: stdout,
            errors: stderr || null,
        });
    } catch (error) {
        console.error("❌ Error decoding instruction:", error);
        return res.status(500).json({
            success: false,
            error: error.message || "Failed to decode instruction",
        });
    }
});

/**
 * GET /api/smart-accounts/check-payment/:xrplAddress
 * Check if payment was received by checking personal account balance or recent transactions
 */
router.get("/check-payment/:xrplAddress", async (req, res) => {
    try {
        const { xrplAddress } = req.params;

        const projectRoot = path.resolve(__dirname, "../..");
        const scriptPath = path.join(projectRoot, "scripts/smartAccounts/checkPaymentStatus.ts");

        // Run script to check payment status
        const { stdout, stderr } = await execAsync(
            `cd ${projectRoot} && XRPL_ADDRESS="${xrplAddress}" npx hardhat run ${scriptPath} --network coston2`,
            { maxBuffer: 10 * 1024 * 1024 }
        );

        console.log("Script stdout:", stdout);
        if (stderr) {
            console.log("Script stderr:", stderr);
        }

        // Parse JSON result from script output
        const jsonMatch = stdout.match(/\{[\s\S]*"hasPayment"[\s\S]*\}/);
        if (!jsonMatch) {
            console.error("[Check-Payment] Full script output:", stdout);
            return res.status(200).json({
                hasPayment: false,
                personalAccount: "0x0000000000000000000000000000000000000000",
                fxrpBalance: "0",
                yesShares: "0",
                noShares: "0",
                message: "Could not determine payment status. Check backend logs.",
            });
        }

        const result = JSON.parse(jsonMatch[0]);
        console.log("[Check-Payment] Result:", result);

        // If personal account is zero, provide helpful message
        if (result.personalAccount === "0x0000000000000000000000000000000000000000") {
            result.message =
                "Personal account not created yet. Make sure Step 1 payment (1 XRP to operator) was sent correctly.";
        }

        return res.status(200).json(result);
    } catch (error) {
        console.error("❌ Error checking payment:", error);
        return res.status(500).json({
            error: error.message || "Failed to check payment status",
        });
    }
});

/**
 * GET /api/smart-accounts/status/:operationId
 * Check status of a smart account operation
 */
router.get("/status/:operationId", async (req, res) => {
    try {
        const operationId = req.params.operationId;
        const operation = smartAccountOperations.get(operationId);

        if (!operation) {
            return res.status(404).json({ error: "Operation not found" });
        }

        res.json(operation);
    } catch (error) {
        console.error("Error checking status:", error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * GET /api/smart-accounts/personal-account/:xrplAddress
 * Get personal account address for an XRPL address
 */
router.get("/personal-account/:xrplAddress", async (req, res) => {
    try {
        const xrplAddress = req.params.xrplAddress;

        const projectRoot = path.resolve(__dirname, "../..");
        const scriptPath = path.join(projectRoot, "scripts/smartAccounts/getPersonalAccount.ts");

        const { stdout } = await execAsync(
            `cd ${projectRoot} && XRPL_ADDRESS=${xrplAddress} npx hardhat run ${scriptPath} --network coston2`,
            { maxBuffer: 10 * 1024 * 1024 }
        );

        // Parse personal account address from output
        const addrMatch = stdout.match(/Personal Account: (0x[a-fA-F0-9]+)/i);
        if (!addrMatch) {
            throw new Error("Failed to parse personal account address from script output");
        }

        res.json({
            xrplAddress,
            personalAccount: addrMatch[1],
        });
    } catch (error) {
        console.error("Error getting personal account:", error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * GET /api/smart-accounts/debug-reservation
 * Deterministic diagnostic for reservation issues
 * Returns one clear status: BAD_MEMO_ASCII, BAD_MEMO_MISSING, OPERATOR_NOT_PROCESSING, etc.
 */
router.get("/debug-reservation", async (req, res) => {
    try {
        const { xrplTxHash, xrplAddress } = req.query;

        if (!xrplAddress) {
            return res.status(400).json({
                error: "xrplAddress query parameter is required",
            });
        }

        console.log(`[Debug-Reservation] Request:`, { xrplTxHash: xrplTxHash || "auto-detect", xrplAddress });

        const projectRoot = path.resolve(__dirname, "../..");
        const scriptPath = path.join(projectRoot, "scripts/smartAccounts/debugReservation.ts");

        // Build command - xrplTxHash is optional
        let command = `cd ${projectRoot} && XRPL_ADDRESS="${xrplAddress}"`;
        if (xrplTxHash) {
            command += ` XRPL_TX_HASH="${xrplTxHash}"`;
        }
        command += ` npx hardhat run ${scriptPath} --network coston2`;

        // Run debug script
        const { stdout, stderr } = await execAsync(command, { maxBuffer: 10 * 1024 * 1024, timeout: 60000 });

        if (stderr) {
            console.log("[Debug-Reservation] Stderr:", stderr);
        }

        // Parse JSON result from script output
        const jsonMatch = stdout.match(/\{[\s\S]*"status"[\s\S]*\}/);
        if (!jsonMatch) {
            console.error("[Debug-Reservation] Full output:", stdout);
            return res.status(500).json({
                status: "ERROR",
                error: "Failed to parse script output",
                rawOutput: stdout.substring(0, 500),
            });
        }

        const result = JSON.parse(jsonMatch[0]);
        console.log("[Debug-Reservation] Result:", result);
        return res.status(200).json(result);
    } catch (error) {
        console.error("❌ Error in debug-reservation:", error);
        return res.status(500).json({
            status: "ERROR",
            error: error.message || "Failed to debug reservation",
        });
    }
});

export { router as smartAccountRoutes };
