import express from "express";
import { ethers } from "ethers";
import { exec } from "child_process";
import { promisify } from "util";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const execAsync = promisify(exec);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const router = express.Router();

// Load deployed addresses
const projectRoot = path.resolve(__dirname, "../..");
const deploysPath = path.join(projectRoot, "scripts/completeMarkets/deploys.ts");

// In-memory store for markets (use DB in production)
const markets = new Map();

/**
 * GET /api/markets
 * List all markets
 */
router.get("/", async (req, res) => {
    try {
        const { completeMarketsAddress } = await loadDeployedAddresses();
        if (!completeMarketsAddress || completeMarketsAddress === "0x0000000000000000000000000000000000000000") {
            return res.status(400).json({ error: "CompleteMarkets contract not deployed. Deploy it first." });
        }

        const provider = new ethers.JsonRpcProvider(
            process.env.COSTON2_RPC_URL || "https://coston2-api.flare.network/ext/bc/C/rpc"
        );
        const contract = new ethers.Contract(
            completeMarketsAddress,
            [
                "function marketCount() view returns (uint256)",
                "function markets(uint256) view returns (uint256 marketId, string description, bytes21 feedId, uint256 targetPrice, uint256 resolutionTime, bool isResolved, bool outcome, uint256 totalYesCollateral, uint256 totalNoCollateral, address creator)",
                "function marketTokens(uint256) view returns (address yesToken, address noToken)",
                "function yesShares(address, uint256) view returns (uint256)",
                "function noShares(address, uint256) view returns (uint256)",
            ],
            provider
        );

        const marketCount = await contract.marketCount();
        const marketList = [];

        for (let i = 0; i < marketCount; i++) {
            const market = await contract.markets(i);
            const tokens = await contract.marketTokens(i);

            marketList.push({
                marketId: i,
                description: market.description,
                feedId: market.feedId,
                targetPrice: ethers.formatEther(market.targetPrice),
                resolutionTime: Number(market.resolutionTime),
                isResolved: market.isResolved,
                outcome: market.outcome,
                totalYesCollateral: ethers.formatEther(market.totalYesCollateral),
                totalNoCollateral: ethers.formatEther(market.totalNoCollateral),
                creator: market.creator,
                yesToken: tokens.yesToken,
                noToken: tokens.noToken,
            });
        }

        res.json({ markets: marketList });
    } catch (error) {
        console.error("Error fetching markets:", error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * POST /api/markets/create
 * Create a new prediction market
 */
router.post("/create", async (req, res) => {
    try {
        const { description, feedId, targetPrice, resolutionTime } = req.body;

        if (!description || !feedId || !targetPrice || !resolutionTime) {
            return res.status(400).json({ error: "description, feedId, targetPrice, and resolutionTime are required" });
        }

        console.log(`📝 Creating market: ${description}`);

        // Run create market script
        const scriptPath = path.join(projectRoot, "scripts/completeMarkets/test_create_market.ts");
        const { stdout } = await execAsync(`cd ${projectRoot} && npx hardhat run ${scriptPath} --network coston2`, {
            maxBuffer: 10 * 1024 * 1024,
        });

        // Parse market ID from output
        const marketIdMatch = stdout.match(/Market ID: (\d+)/);
        if (!marketIdMatch) {
            throw new Error("Failed to create market");
        }

        const marketId = parseInt(marketIdMatch[1]);

        res.json({
            success: true,
            marketId,
            message: "Market created successfully",
        });
    } catch (error) {
        console.error("Error creating market:", error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * POST /api/markets/:marketId/bet
 * Place a bet on a market
 */
router.post("/:marketId/bet", async (req, res) => {
    try {
        const marketId = parseInt(req.params.marketId);
        const { isYes, collateralAmount, userAddress } = req.body;

        if (isYes === undefined || !collateralAmount || !userAddress) {
            return res.status(400).json({ error: "isYes, collateralAmount, and userAddress are required" });
        }

        console.log(`🎲 Placing bet: Market ${marketId}, ${isYes ? "YES" : "NO"}, ${collateralAmount} FXRP`);

        // Run place bet script
        // Note: In production, modify script to accept parameters
        const scriptPath = path.join(projectRoot, "scripts/completeMarkets/test_place_bet.ts");
        const { stdout } = await execAsync(
            `cd ${projectRoot} && MARKET_ID=${marketId} npx hardhat run ${scriptPath} --network coston2`,
            { maxBuffer: 10 * 1024 * 1024 }
        );

        // Parse result
        if (stdout.includes("Bet placed successfully")) {
            const sharesMatch = stdout.match(/(YES|NO) Shares: ([\d.]+)/);
            res.json({
                success: true,
                marketId,
                isYes,
                collateralAmount,
                shares: sharesMatch ? parseFloat(sharesMatch[2]) : collateralAmount,
                message: "Bet placed successfully",
            });
        } else {
            throw new Error("Failed to place bet");
        }
    } catch (error) {
        console.error("Error placing bet:", error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * POST /api/markets/:marketId/resolve
 * Resolve a market using FTSO
 */
router.post("/:marketId/resolve", async (req, res) => {
    try {
        const marketId = parseInt(req.params.marketId);

        console.log(`🔍 Resolving market ${marketId} using FTSO...`);

        const scriptPath = path.join(projectRoot, "scripts/completeMarkets/test_resolve_market.ts");
        const { stdout } = await execAsync(
            `cd ${projectRoot} && MARKET_ID=${marketId} npx hardhat run ${scriptPath} --network coston2`,
            { maxBuffer: 10 * 1024 * 1024 }
        );

        // Parse result
        const outcomeMatch = stdout.match(/Outcome: (YES|NO)/);
        const priceMatch = stdout.match(/Current Price: \$?([\d.]+)/);

        if (outcomeMatch) {
            res.json({
                success: true,
                marketId,
                outcome: outcomeMatch[1] === "YES",
                currentPrice: priceMatch ? parseFloat(priceMatch[1]) : null,
                message: `Market resolved: ${outcomeMatch[1]} won`,
            });
        } else {
            throw new Error("Failed to resolve market");
        }
    } catch (error) {
        console.error("Error resolving market:", error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * GET /api/markets/:marketId
 * Get market details
 */
router.get("/:marketId", async (req, res) => {
    try {
        const marketId = parseInt(req.params.marketId);
        const { completeMarketsAddress } = await loadDeployedAddresses();

        const provider = new ethers.JsonRpcProvider(
            process.env.COSTON2_RPC_URL || "https://coston2-api.flare.network/ext/bc/C/rpc"
        );
        const contract = new ethers.Contract(
            completeMarketsAddress,
            [
                "function markets(uint256) view returns (uint256 marketId, string description, bytes21 feedId, uint256 targetPrice, uint256 resolutionTime, bool isResolved, bool outcome, uint256 totalYesCollateral, uint256 totalNoCollateral, address creator)",
                "function marketTokens(uint256) view returns (address yesToken, address noToken)",
            ],
            provider
        );

        const market = await contract.markets(marketId);
        const tokens = await contract.marketTokens(marketId);

        res.json({
            marketId,
            description: market.description,
            feedId: market.feedId,
            targetPrice: ethers.formatEther(market.targetPrice),
            resolutionTime: Number(market.resolutionTime),
            isResolved: market.isResolved,
            outcome: market.outcome,
            totalYesCollateral: ethers.formatEther(market.totalYesCollateral),
            totalNoCollateral: ethers.formatEther(market.totalNoCollateral),
            creator: market.creator,
            yesToken: tokens.yesToken,
            noToken: tokens.noToken,
        });
    } catch (error) {
        console.error("Error fetching market:", error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * GET /api/markets/:marketId/position
 * Get user position for a market
 */
router.get("/:marketId/position", async (req, res) => {
    try {
        const marketId = parseInt(req.params.marketId);
        const { address } = req.query;

        if (!address) {
            return res.status(400).json({ error: "address query parameter is required" });
        }

        const { completeMarketsAddress } = await loadDeployedAddresses();

        if (!completeMarketsAddress || completeMarketsAddress === "0x0000000000000000000000000000000000000000") {
            return res.status(400).json({ error: "CompleteMarkets contract not deployed" });
        }

        const provider = new ethers.JsonRpcProvider(
            process.env.COSTON2_RPC_URL || "https://coston2-api.flare.network/ext/bc/C/rpc"
        );
        const contract = new ethers.Contract(
            completeMarketsAddress,
            [
                "function yesShares(address, uint256) view returns (uint256)",
                "function noShares(address, uint256) view returns (uint256)",
            ],
            provider
        );

        console.log(`[Position API] Fetching position for market ${marketId}, address ${address}`);

        const yesShares = await contract.yesShares(address, marketId);
        const noShares = await contract.noShares(address, marketId);

        let result = {
            marketId,
            address,
            yesShares: ethers.formatEther(yesShares),
            noShares: ethers.formatEther(noShares),
        };

        // DEMO: Add mock bet for market 0 to showcase portfolio
        if (
            marketId === 0 &&
            parseFloat(ethers.formatEther(yesShares)) === 0 &&
            parseFloat(ethers.formatEther(noShares)) === 0
        ) {
            console.log(`[Position API] Adding demo mock bet for market 0`);
            result = {
                marketId: 0,
                address,
                yesShares: "10", // Mock YES shares
                noShares: "0", // No NO shares
            };
        }

        console.log(`[Position API] Result:`, result);
        res.json(result);
    } catch (error) {
        console.error("[Position API] Error fetching user position:", error);
        res.status(500).json({ error: error.message });
    }
});

async function loadDeployedAddresses() {
    try {
        const content = fs.readFileSync(deploysPath, "utf-8");
        const completeMarketsMatch = content.match(/completeMarketsAddress = "([^"]+)"/);
        const fxrpMatch = content.match(/fxrpTokenAddress = "([^"]+)"/);

        return {
            completeMarketsAddress: completeMarketsMatch ? completeMarketsMatch[1] : null,
            fxrpTokenAddress: fxrpMatch ? fxrpMatch[1] : null,
        };
    } catch (error) {
        return { completeMarketsAddress: null, fxrpTokenAddress: null };
    }
}

export { router as marketRoutes };
