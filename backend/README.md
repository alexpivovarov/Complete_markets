# Complete Markets Backend API

Backend API for the Complete Markets betting platform.

## Features

1. **XRP → FXRP Conversion**
    - Initiate minting process
    - Check minting status
    - Execute minting after XRPL payment

2. **Market Operations**
    - Create prediction markets
    - List all markets
    - Place bets with FXRP collateral
    - Resolve markets using FTSO
    - Get market details

3. **Price Queries**
    - Get current FTSO prices
    - List available feeds

## Setup

1. **Install Dependencies**

```bash
cd backend
npm install
```

2. **Environment Variables**

Create a `.env` file in the `backend/` directory:

```env
PORT=3001
COSTON2_RPC_URL=https://coston2-api.flare.network/ext/bc/C/rpc
PRIVATE_KEY=0x... # Your Flare private key
XRPL_SECRET=sEd... # Your XRPL secret
```

3. **Deploy Contracts First**

Before using the API, deploy the CompleteMarkets contract:

```bash
cd ..
npx hardhat run scripts/deploy_complete_markets.ts --network coston2
```

## Running

```bash
# Development (with auto-reload)
npm run dev

# Production
npm start
```

The API will run on `http://localhost:3001`

## API Endpoints

### Health Check

```
GET /health
```

### XRP → FXRP Conversion

**Initiate Minting**

```
POST /api/mint/initiate
Body: { "amountXRP": "10", "userAddress": "0x..." }
```

**Check Status**

```
GET /api/mint/status/:reservationId
```

**Execute Minting**

```
POST /api/mint/execute/:reservationId
Body: { "xrplTransactionHash": "..." }
```

### Markets

**List Markets**

```
GET /api/markets
```

**Create Market**

```
POST /api/markets/create
Body: {
  "description": "Will XRP price be > $0.60 in 24 hours?",
  "feedId": "XRP/USD",
  "targetPrice": "0.6",
  "resolutionTime": 1735689600
}
```

**Place Bet**

```
POST /api/markets/:marketId/bet
Body: {
  "isYes": true,
  "collateralAmount": "1.0",
  "userAddress": "0x..."
}
```

**Resolve Market**

```
POST /api/markets/:marketId/resolve
```

**Get Market Details**

```
GET /api/markets/:marketId
```

### Prices

**Get Current Price**

```
GET /api/prices/:feedId
Example: GET /api/prices/XRP%2FUSD
```

**List Available Feeds**

```
GET /api/prices/feeds/list
```

## Example Flow

1. **Convert XRP to FXRP**

    ```bash
    curl -X POST http://localhost:3001/api/mint/initiate \
      -H "Content-Type: application/json" \
      -d '{"amountXRP": "10", "userAddress": "0x..."}'
    ```

2. **Create a Market**

    ```bash
    curl -X POST http://localhost:3001/api/markets/create \
      -H "Content-Type: application/json" \
      -d '{
        "description": "Will XRP be > $0.60?",
        "feedId": "XRP/USD",
        "targetPrice": "0.6",
        "resolutionTime": 1735689600
      }'
    ```

3. **Place a Bet**

    ```bash
    curl -X POST http://localhost:3001/api/markets/0/bet \
      -H "Content-Type: application/json" \
      -d '{
        "isYes": true,
        "collateralAmount": "1.0",
        "userAddress": "0x..."
      }'
    ```

4. **Resolve Market**
    ```bash
    curl -X POST http://localhost:3001/api/markets/0/resolve
    ```

## Notes

- The backend uses in-memory storage for simplicity. In production, use a database.
- Scripts are executed via `child_process` - in production, use proper service integration.
- FTSO price verification happens automatically when resolving markets.
