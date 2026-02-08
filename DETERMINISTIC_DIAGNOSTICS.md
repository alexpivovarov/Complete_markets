# Deterministic Diagnostics System

## Overview

Implemented a deterministic diagnostic system that returns clear status codes for why Step 2 never appears after Step 1 payment.

## Status Codes

The system returns ONE of these statuses:

1. **BAD_MEMO_ASCII** - Memo was sent as ASCII text (starts with "3436") instead of raw hex bytes
2. **BAD_MEMO_MISSING** - No memo found in XRPL transaction
3. **BAD_MEMO_FORMAT** - Memo exists but doesn't start with "46" or "3436"
4. **OPERATOR_NOT_PROCESSING** - Events exist but personal account not created (operator hasn't processed)
5. **WRONG_CHAIN_OR_CONTRACT** - No CollateralReserved events found at all (wrong network/contract)
6. **EVENT_EXISTS_BUT_MINTER_MISMATCH** - Events exist but not for your minter address
7. **EVENT_FOUND** - Reservation event found! Returns reservationId, blockNumber, txHash

## Implementation

### 1. XRPL Memo Check (`verifyXrplPayment.ts`)

- Reads XRPL transaction by hash
- Extracts `Memo.MemoData` (hex string)
- Returns structured JSON:
    ```json
    {
        "xrplValidated": true,
        "destination": "r...",
        "amount": "1",
        "memoDataPrefix": "46",
        "memoStatus": "OK"
    }
    ```

### 2. Event Scan (`debugReservation.ts`)

- **Step 1**: Scans WITHOUT filters (wide range: currentBlock - 5000)
- If total events == 0 → returns `WRONG_CHAIN_OR_CONTRACT` with:
    - `rpcUrl`
    - `chainId`
    - `assetManagerAddress`
- **Step 2**: Filters by minter (personal account EVM address)
- If none found → returns `EVENT_EXISTS_BUT_MINTER_MISMATCH` with last 5 unique minters
- If found → returns `EVENT_FOUND` with:
    - `reservationId`
    - `agentVault`
    - `minter`
    - `blockNumber`
    - `txHash`
    - `paymentReference`
    - `valueUBA`

### 3. Backend Endpoint

**GET** `/api/smart-accounts/debug-reservation?xrplAddress=...&xrplTxHash=...`

- `xrplAddress` (required)
- `xrplTxHash` (optional - will auto-detect from recent transactions if not provided)

Returns JSON with `status` field and relevant details.

### 4. Frontend Integration

- After 60 seconds stuck at Step 1, automatically calls debug endpoint
- Displays clear status message based on result
- Shows actionable information (e.g., "Memo is ASCII-encoded, resend with raw hex")

## Usage

### Manual Debug

```bash
# With transaction hash
curl "http://localhost:3001/api/smart-accounts/debug-reservation?xrplAddress=r...&xrplTxHash=..."

# Auto-detect transaction hash
curl "http://localhost:3001/api/smart-accounts/debug-reservation?xrplAddress=r..."
```

### Example Responses

**BAD_MEMO_ASCII:**

```json
{
    "status": "BAD_MEMO_ASCII",
    "memoDataPrefix": "3436"
}
```

**OPERATOR_NOT_PROCESSING:**

```json
{
    "status": "OPERATOR_NOT_PROCESSING",
    "totalEvents": 15,
    "recentMinters": ["0x...", "0x..."],
    "personalAccount": "0x0000000000000000000000000000000000000000"
}
```

**EVENT_FOUND:**

```json
{
    "status": "EVENT_FOUND",
    "reservationId": "12345",
    "agentVault": "0x...",
    "minter": "0x...",
    "blockNumber": "12345678",
    "txHash": "0x...",
    "paymentReference": "0x...",
    "valueUBA": "1000000"
}
```

## Files Changed

1. `scripts/smartAccounts/verifyXrplPayment.ts` - Structured memo check
2. `scripts/smartAccounts/debugReservation.ts` - Main diagnostic script
3. `backend/routes/smartAccounts.js` - Added `/debug-reservation` endpoint
4. `frontend/app/markets/[id]/page.tsx` - Auto-calls debug after 60s

## Key Features

- ✅ Deterministic status codes (no guessing)
- ✅ Wide event scan (5000 blocks) without filters first
- ✅ Filters by minter (more reliable than agentVault)
- ✅ Auto-detects XRPL transaction hash if not provided
- ✅ Clear error messages with actionable information
- ✅ Automatic frontend integration (calls after 60s)
