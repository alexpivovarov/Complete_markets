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

        if (!marketId || isYes === undefined || !collateralAmount) {
            return res.status(400).json({ error: "marketId, isYes, and collateralAmount are required" });
        }

        console.log(`📝 Registering betting instruction: Market ${marketId}, ${isYes ? "Yes" : "No"}, ${collateralAmount} FXRP`);

        const projectRoot = path.resolve(__dirname, "../..");
        const scriptPath = path.join(projectRoot, "scripts/smartAccounts/registerBettingInstruction.ts");

        // Run script to register instruction
        const { stdout } = await execAsync(
            `cd ${projectRoot} && MARKET_ID=${marketId} IS_YES=${isYes} COLLATERAL_AMOUNT=${collateralAmount} npx hardhat run ${scriptPath} --network coston2`,
            { maxBuffer: 10 * 1024 * 1024 }
        );

        // Parse memo from output
        const memoMatch = stdout.match(/Final XRPL Memo: ([0-9a-fA-F]+)/);
        if (!memoMatch) {
            throw new Error("Failed to parse instruction memo from script output");
        }

        const operationId = Date.now().toString();
        smartAccountOperations.set(operationId, {
            type: "betting",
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
            status: "registered",
            message: "Betting instruction registered. Send XRPL payment with this memo to trigger betting.",
        });
    } catch (error) {
        console.error("Error registering betting instruction:", error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * POST /api/smart-accounts/send-minting-payment
 * Send XRPL payment to trigger FXRP minting via smart account
 */
router.post("/send-minting-payment", async (req, res) => {
    try {
        const { lots } = req.body;

        if (!lots || lots < 1) {
            return res.status(400).json({ error: "lots must be >= 1" });
        }

        console.log(`💸 Sending XRPL payment for minting ${lots} lot(s) via smart account...`);

        const projectRoot = path.resolve(__dirname, "../..");
        const scriptPath = path.join(projectRoot, "scripts/smartAccounts/sendMintingPayment.ts");

        // Run script to create instruction and send payment
        const { stdout } = await execAsync(
            `cd ${projectRoot} && LOTS=${lots} npx hardhat run ${scriptPath} --network coston2`,
            { maxBuffer: 10 * 1024 * 1024 }
        );

        // Parse transaction hash from output
        const txMatch = stdout.match(/Transaction hash: ([a-fA-F0-9]+)/i);
        if (!txMatch) {
            throw new Error("Failed to parse transaction hash from script output");
        }

        res.json({
            success: true,
            transactionHash: txMatch[1],
            explorerUrl: `https://testnet.xrpl.org/transactions/${txMatch[1]}`,
            message: "XRPL payment sent. Minting will be processed via smart account.",
        });
    } catch (error) {
        console.error("Error sending minting payment:", error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * POST /api/smart-accounts/send-betting-payment
 * Send XRPL payment to trigger betting via smart account
 */
router.post("/send-betting-payment", async (req, res) => {
    try {
        const { operationId, xrplAddress } = req.body;

        if (!operationId || !xrplAddress) {
            return res.status(400).json({ error: "operationId and xrplAddress are required" });
        }

        const operation = smartAccountOperations.get(operationId);
        if (!operation) {
            return res.status(404).json({ error: "Operation not found" });
        }

        if (operation.status !== "registered") {
            return res.status(400).json({ error: `Invalid status: ${operation.status}. Expected: registered` });
        }

        console.log(`💸 Sending XRPL payment for betting operation ${operationId}...`);

        const projectRoot = path.resolve(__dirname, "../..");
        const scriptPath = path.join(projectRoot, "scripts/smartAccounts/sendBettingPayment.ts");

        // Run script to send payment (pass memo directly)
        const { stdout } = await execAsync(
            `cd ${projectRoot} && MEMO=${operation.memo} XRPL_ADDRESS=${xrplAddress} npx hardhat run ${scriptPath} --network coston2`,
            { maxBuffer: 10 * 1024 * 1024 }
        );

        // Parse transaction hash from output
        const txMatch = stdout.match(/Transaction hash: ([a-fA-F0-9]+)/i);
        if (!txMatch) {
            throw new Error("Failed to parse transaction hash from script output");
        }

        operation.status = "payment_sent";
        operation.xrplTransactionHash = txMatch[1];

        res.json({
            success: true,
            transactionHash: txMatch[1],
            explorerUrl: `https://testnet.xrpl.org/transactions/${txMatch[1]}`,
            message: "XRPL payment sent. Betting will be processed via smart account.",
        });
    } catch (error) {
        console.error("Error sending betting payment:", error);
        res.status(500).json({ error: error.message });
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

