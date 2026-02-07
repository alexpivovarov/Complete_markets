# XRP → FXRP Conversion API Design

## Overview

Backend API to handle the 3-step FAssets minting process for users.

## Endpoints

### 1. POST `/api/mint/initiate`

**Start the minting process - Reserve Collateral**

Request:

```json
{
    "amountXRP": "10",
    "userAddress": "0x..."
}
```

Response:

```json
{
    "reservationId": 25915985,
    "paymentAddress": "r4uKJRy9mjxGHw1yzS1SrtaKCUwT66MCcP",
    "paymentReference": "0x46425052664100010000000000000000000000000000000000000000018b7251",
    "amountXRP": "10.025",
    "status": "awaiting_payment"
}
```

### 2. GET `/api/mint/status/:reservationId`

**Check minting status**

Response:

```json
{
  "reservationId": 25915985,
  "status": "awaiting_payment" | "payment_received" | "proof_pending" | "minting" | "completed" | "failed",
  "step1": true,  // Collateral reserved
  "step2": false, // XRP payment received
  "step3": false, // FXRP minted
  "fdcRoundId": 1244912,
  "transactionHash": "0x...",
  "error": null
}
```

### 3. POST `/api/mint/execute/:reservationId`

**Execute minting after XRP payment (called by backend worker or user)**

Request:

```json
{
    "xrplTransactionHash": "F6EAFF98FE7BAC85D52C7AE481F2AA54D8C2CE394802A1AF83B49AB9FD4C0181"
}
```

Response:

```json
{
    "status": "processing",
    "fdcRoundId": 1244912,
    "estimatedTime": "3-5 minutes"
}
```

## Implementation Notes

1. **Step 1 (Reserve Collateral)**: Frontend calls `/api/mint/initiate`, gets payment instructions
2. **Step 2 (XRP Payment)**: User sends XRP via Xaman wallet with payment reference
3. **Step 3 (Execute Minting)**:
    - Backend worker polls XRPL for payment
    - Once found, submits to FDC
    - Polls FDC for proof
    - Executes minting
    - Updates status

## Database Schema (if using DB)

```sql
CREATE TABLE minting_requests (
  id SERIAL PRIMARY KEY,
  reservation_id BIGINT UNIQUE,
  user_address VARCHAR(42),
  amount_xrp DECIMAL(18,6),
  payment_address VARCHAR(35),
  payment_reference VARCHAR(66),
  xrpl_tx_hash VARCHAR(64),
  fdc_round_id INT,
  status VARCHAR(20),
  created_at TIMESTAMP,
  completed_at TIMESTAMP
);
```
