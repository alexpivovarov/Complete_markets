# FTSO Price History Database Setup

## Overview

This implementation stores real FTSO price data in a SQLite database to build historical price charts. The system:

1. **Queries FTSO contract directly** for current prices (block-latency feeds, updates every ~1.8s)
2. **Stores prices in SQLite database** every 90 seconds (matching anchor feed cadence)
3. **Serves historical data** from the database for the price chart

## Installation

You need to install the `better-sqlite3` package:

```bash
cd backend
npm install better-sqlite3
```

## How It Works

### 1. Database Service (`services/priceHistoryDB.js`)

- Creates SQLite database at `backend/data/ftso_prices.db`
- Stores price points with: feed_id, price, value, decimals, timestamp, source
- Provides functions to query historical data

### 2. Price Collector (`services/ftsoPriceCollector.js`)

- Fetches current price from FTSO contract every 90 seconds
- Stores prices in the database
- Automatically starts when the backend server starts

### 3. FTSO Route (`routes/ftso.js`)

- **First**: Tries to get historical data from database (real data)
- **Second**: Gets current price from FTSO contract (live data)
- **Third**: Falls back to contract query + generation if no DB data
- **Last**: Falls back to mock data if everything fails

## Database Schema

```sql
CREATE TABLE price_history (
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
```

## Usage

The system automatically:

1. Initializes the database when the server starts
2. Starts collecting prices every 90 seconds
3. Serves historical data from the database

### API Endpoint

```
GET /api/ftso/btc-price-history?hours=24
```

Returns:

- `dataPoints`: Array of real historical price data from database
- `currentPrice`: Latest price from FTSO contract
- `source`: "Database (Real Historical Data)"

## Notes

- **Initial State**: When the database is empty, the API will fall back to contract queries or mock data
- **Data Accumulation**: Historical data builds up over time as prices are collected
- **Storage**: Database file is stored at `backend/data/ftso_prices.db`
- **Cleanup**: Old prices (older than 30 days) can be cleaned up using `cleanupOldPrices()`

## Troubleshooting

1. **Database not created**: Check that `backend/data/` directory is writable
2. **No prices being collected**: Check backend logs for FTSO contract connection errors
3. **Empty database**: Wait 90 seconds after server start for first price to be collected
