# Complete Markets Frontend

Simple UI to test the Complete Markets backend API.

## Setup

1. **Install dependencies** (if using Next.js):

```bash
cd frontend
npm install
```

2. **Set API URL** (optional, defaults to `http://localhost:3001`):
   Create a `.env.local` file:

```env
NEXT_PUBLIC_API_URL=http://localhost:3001
```

3. **Run the frontend**:

```bash
npm run dev
```

## Testing Flow

1. **Start Backend** (in separate terminal):

```bash
cd backend
npm start
```

2. **Start Frontend**:

```bash
cd frontend
npm run dev
```

3. **Open Browser**: Navigate to `http://localhost:3000/api` (or your Next.js port)

4. **Test Features**:
    - Click "Test Connection" to verify API is running
    - Click "Initiate Minting" to start XRP → FXRP conversion
    - Click "Create Market" to create a prediction market
    - Click "Get XRP Price" to query FTSO price
    - Click "Place Bet" on a market to bet with FXRP
    - Click "Resolve" to resolve market using FTSO

## Features

- ✅ API connection testing
- ✅ XRP → FXRP conversion initiation
- ✅ Market creation
- ✅ Market listing
- ✅ Betting on markets
- ✅ Market resolution via FTSO
- ✅ FTSO price queries

## Notes

- This is a simple test UI. For production, integrate with wallet (MetaMask, etc.)
- Replace placeholder addresses with actual user addresses
- Add proper error handling and loading states
- Add transaction status polling for minting
