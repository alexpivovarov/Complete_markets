import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { mintingRoutes } from "./routes/minting.js";
import { marketRoutes } from "./routes/markets.js";
import { priceRoutes } from "./routes/prices.js";
import { smartAccountRoutes } from "./routes/smartAccounts.js";
import { ftsoRoutes } from "./routes/ftso.js";
import { initDatabase } from "./services/priceHistoryDB.js";
import { initPriceCollector, startCollecting } from "./services/ftsoPriceCollector.js";

// Load .env from project root (parent directory)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Health check
app.get("/health", (req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// API Routes
app.use("/api/mint", mintingRoutes);
app.use("/api/markets", marketRoutes);
app.use("/api/prices", priceRoutes);
app.use("/api/smart-accounts", smartAccountRoutes);
app.use("/api/ftso", ftsoRoutes);

// Error handling
app.use((err, req, res, next) => {
    console.error("Error:", err);
    res.status(500).json({ error: err.message || "Internal server error" });
});

// Initialize database and start price collection
async function initializeServices() {
    try {
        // Initialize database
        initDatabase();
        console.log("✅ Price history database initialized");
        
        // Initialize and start price collector
        if (initPriceCollector()) {
            // Start collecting prices every 90 seconds (anchor feed cadence)
            startCollecting(90);
            console.log("✅ FTSO price collector started (collecting every 90 seconds)");
        } else {
            console.warn("⚠️  FTSO price collector initialization failed");
        }
    } catch (error) {
        console.error("❌ Error initializing services:", error);
    }
}

app.listen(PORT, async () => {
    console.log(`🚀 Complete Markets API running on http://localhost:${PORT}`);
    console.log(`📋 Health check: http://localhost:${PORT}/health`);
    
    // Initialize services after server starts
    await initializeServices();
});
