import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";
import { dirname } from "path";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Database file path
const DB_PATH = path.resolve(__dirname, "../data/ftso_prices.db");

let db = null;

/**
 * Initialize the database connection and create tables if they don't exist
 */
export function initDatabase() {
    try {
        // Ensure data directory exists
        const dbDir = path.dirname(DB_PATH);
        if (!fs.existsSync(dbDir)) {
            fs.mkdirSync(dbDir, { recursive: true });
        }

        db = new Database(DB_PATH);
        
        // Enable WAL mode for better concurrency
        db.pragma("journal_mode = WAL");
        
        // Create price_history table
        db.exec(`
            CREATE TABLE IF NOT EXISTS price_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                feed_id TEXT NOT NULL,
                price REAL NOT NULL,
                value TEXT NOT NULL,
                decimals INTEGER NOT NULL,
                timestamp INTEGER NOT NULL,
                source TEXT NOT NULL,
                created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
                UNIQUE(feed_id, timestamp)
            );
            
            CREATE INDEX IF NOT EXISTS idx_feed_timestamp ON price_history(feed_id, timestamp DESC);
            CREATE INDEX IF NOT EXISTS idx_timestamp ON price_history(timestamp DESC);
        `);
        
        console.log(`[PriceHistoryDB] Database initialized at ${DB_PATH}`);
        return db;
    } catch (error) {
        console.error("[PriceHistoryDB] Error initializing database:", error);
        throw error;
    }
}

/**
 * Get database instance (initialize if needed)
 */
function getDB() {
    if (!db) {
        initDatabase();
    }
    return db;
}

/**
 * Store a price point in the database
 * @param {string} feedId - The FTSO feed ID (e.g., BTC/USD)
 * @param {number} price - The converted price
 * @param {string} value - The raw value from FTSO
 * @param {number} decimals - The decimals from FTSO
 * @param {number} timestamp - Unix timestamp in seconds
 * @param {string} source - Source of the price (e.g., "FTSO Contract", "Anchor Feed")
 */
export function storePrice(feedId, price, value, decimals, timestamp, source = "FTSO Contract") {
    try {
        const database = getDB();
        const stmt = database.prepare(`
            INSERT OR REPLACE INTO price_history 
            (feed_id, price, value, decimals, timestamp, source)
            VALUES (?, ?, ?, ?, ?, ?)
        `);
        
        stmt.run(feedId, price, value, decimals, timestamp, source);
        console.log(`[PriceHistoryDB] Stored price for ${feedId}: $${price} at ${new Date(timestamp * 1000).toISOString()}`);
    } catch (error) {
        console.error("[PriceHistoryDB] Error storing price:", error);
        throw error;
    }
}

/**
 * Get historical prices for a feed within a time range
 * @param {string} feedId - The FTSO feed ID
 * @param {number} startTimestamp - Start timestamp in milliseconds
 * @param {number} endTimestamp - End timestamp in milliseconds
 * @param {number} limit - Maximum number of records to return (default: 1000)
 * @returns {Array} Array of price history objects
 */
export function getHistoricalPrices(feedId, startTimestamp, endTimestamp, limit = 1000) {
    try {
        const database = getDB();
        const stmt = database.prepare(`
            SELECT 
                price,
                timestamp,
                source
            FROM price_history
            WHERE feed_id = ? 
                AND timestamp >= ? 
                AND timestamp <= ?
            ORDER BY timestamp ASC
            LIMIT ?
        `);
        
        const rows = stmt.all(
            feedId,
            Math.floor(startTimestamp / 1000), // Convert to seconds
            Math.floor(endTimestamp / 1000),
            limit
        );
        
        // Convert to data points format
        return rows.map(row => ({
            timestamp: row.timestamp * 1000, // Convert back to milliseconds
            price: row.price,
            date: new Date(row.timestamp * 1000).toISOString(),
            source: row.source,
        }));
    } catch (error) {
        console.error("[PriceHistoryDB] Error getting historical prices:", error);
        return [];
    }
}

/**
 * Get the latest price for a feed
 * @param {string} feedId - The FTSO feed ID
 * @returns {Object|null} Latest price object or null
 */
export function getLatestPrice(feedId) {
    try {
        const database = getDB();
        const stmt = database.prepare(`
            SELECT 
                price,
                value,
                decimals,
                timestamp,
                source
            FROM price_history
            WHERE feed_id = ?
            ORDER BY timestamp DESC
            LIMIT 1
        `);
        
        const row = stmt.get(feedId);
        if (!row) {
            return null;
        }
        
        return {
            price: row.price,
            value: row.value,
            decimals: row.decimals,
            timestamp: row.timestamp * 1000, // Convert to milliseconds
            source: row.source,
        };
    } catch (error) {
        console.error("[PriceHistoryDB] Error getting latest price:", error);
        return null;
    }
}

/**
 * Get price statistics for a feed
 * @param {string} feedId - The FTSO feed ID
 * @param {number} hours - Number of hours to look back
 * @returns {Object} Statistics object
 */
export function getPriceStats(feedId, hours = 24) {
    try {
        const database = getDB();
        const cutoffTime = Math.floor((Date.now() - hours * 60 * 60 * 1000) / 1000);
        
        const stmt = database.prepare(`
            SELECT 
                MIN(price) as min_price,
                MAX(price) as max_price,
                AVG(price) as avg_price,
                COUNT(*) as count
            FROM price_history
            WHERE feed_id = ? AND timestamp >= ?
        `);
        
        const row = stmt.get(feedId, cutoffTime);
        return {
            min: row.min_price || 0,
            max: row.max_price || 0,
            avg: row.avg_price || 0,
            count: row.count || 0,
        };
    } catch (error) {
        console.error("[PriceHistoryDB] Error getting price stats:", error);
        return { min: 0, max: 0, avg: 0, count: 0 };
    }
}

/**
 * Clean up old price records (older than specified days)
 * @param {number} days - Number of days to keep (default: 30)
 */
export function cleanupOldPrices(days = 30) {
    try {
        const database = getDB();
        const cutoffTime = Math.floor((Date.now() - days * 24 * 60 * 60 * 1000) / 1000);
        
        const stmt = database.prepare(`
            DELETE FROM price_history
            WHERE timestamp < ?
        `);
        
        const result = stmt.run(cutoffTime);
        console.log(`[PriceHistoryDB] Cleaned up ${result.changes} old price records`);
        return result.changes;
    } catch (error) {
        console.error("[PriceHistoryDB] Error cleaning up old prices:", error);
        return 0;
    }
}

/**
 * Close the database connection
 */
export function closeDatabase() {
    if (db) {
        db.close();
        db = null;
        console.log("[PriceHistoryDB] Database connection closed");
    }
}

