import express from "express";
import { ethers } from "ethers";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const router = express.Router();

const projectRoot = path.resolve(__dirname, "../..");

/**
 * GET /api/prices/:feedId
 * Get current price from FTSO for a feed
 */
router.get("/:feedId", async (req, res) => {
    try {
        const { feedId } = req.params;
        const { completeMarketsAddress } = await loadDeployedAddresses();

        if (!completeMarketsAddress || completeMarketsAddress === "0x0000000000000000000000000000000000000000") {
            return res.status(400).json({ error: "CompleteMarkets contract not deployed" });
        }

        const provider = new ethers.JsonRpcProvider(
            process.env.COSTON2_RPC_URL || "https://coston2-api.flare.network/ext/bc/C/rpc"
        );
        const contract = new ethers.Contract(
            completeMarketsAddress,
            ["function getCurrentPrice(bytes21 feedId) view returns (uint256 price)"],
            provider
        );

        // Convert feedId string to bytes21
        const feedIdBytes = ethers.hexlify(ethers.toUtf8Bytes(feedId)).slice(0, 44); // bytes21 = 21 bytes = 42 hex chars + 0x

        const price = await contract.getCurrentPrice(feedIdBytes);
        const priceFormatted = ethers.formatEther(price);

        res.json({
            feedId,
            price: priceFormatted,
            priceWei: price.toString(),
        });
    } catch (error) {
        console.error("Error fetching price:", error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * GET /api/prices/feeds/list
 * List available FTSO feeds
 */
router.get("/feeds/list", (req, res) => {
    res.json({
        feeds: [
            {
                feedId: "XRP/USD",
                feedIdHex: "0x015852505f55534400000000000000000000000000",
                description: "XRP to USD price feed",
            },
            {
                feedId: "BTC/USD",
                feedIdHex: "0x014254432f55534400000000000000000000000000",
                description: "Bitcoin to USD price feed",
            },
            {
                feedId: "ETH/USD",
                feedIdHex: "0x014554482f55534400000000000000000000000000",
                description: "Ethereum to USD price feed",
            },
        ],
    });
});

async function loadDeployedAddresses() {
    try {
        const deploysPath = path.join(projectRoot, "scripts/completeMarkets/deploys.ts");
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

export { router as priceRoutes };
