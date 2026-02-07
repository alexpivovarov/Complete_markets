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
            console.error("Full script output:", stdout);
            return res.status(200).json({
                hasPayment: false,
                message: "Could not determine payment status",
            });
        }

        const result = JSON.parse(jsonMatch[0]);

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

export { router as smartAccountRoutes };
