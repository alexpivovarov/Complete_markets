# Smart Account Integration for Complete Markets

This directory contains scripts and utilities for integrating Flare Smart Accounts into the Complete Markets application. Smart accounts allow users to trigger Flare smart contract functions (minting FXRP and placing bets) via XRPL payments.

## Overview

Smart accounts enable a seamless flow where:

1. **Minting**: Users send XRPL payments with encoded instructions → FXRP is minted to their personal account
2. **Betting**: Users register betting instructions → Send XRPL payments → Bets are placed automatically

## Key Components

### Utilities (`../utils/smartAccounts.ts`)

- `getMasterController()` - Get Master Account Controller contract
- `getPersonalAccount(xrplAddress)` - Get personal account for an XRPL address
- `checkPersonalAccount()` - Check account balance and status
- `registerBettingInstruction()` - Register custom instruction for betting
- `createMintingInstruction()` - Create FXRP minting instruction
- `sendXrplMemoPayment()` - Send XRPL payment with memo

### Scripts

#### `registerBettingInstruction.ts`

Registers a custom instruction for betting on a market.

**Usage:**

```bash
MARKET_ID=0 IS_YES=true COLLATERAL_AMOUNT=10000000000000000000 npx hardhat run scripts/smartAccounts/registerBettingInstruction.ts --network coston2
```

#### `sendMintingPayment.ts`

Sends XRPL payment to trigger FXRP minting via smart account.

**Usage:**

```bash
LOTS=1 npx hardhat run scripts/smartAccounts/sendMintingPayment.ts --network coston2
```

#### `sendBettingPayment.ts`

Sends XRPL payment to trigger betting via smart account.

**Usage:**

```bash
MEMO=99... XRPL_ADDRESS=r... npx hardhat run scripts/smartAccounts/sendBettingPayment.ts --network coston2
```

#### `getPersonalAccount.ts`

Gets the personal account address for an XRPL address.

**Usage:**

```bash
XRPL_ADDRESS=r... npx hardhat run scripts/smartAccounts/getPersonalAccount.ts --network coston2
```

## Backend API

The backend exposes the following endpoints:

### `POST /api/smart-accounts/register-betting`

Register a betting instruction.

**Request:**

```json
{
    "marketId": 0,
    "isYes": true,
    "collateralAmount": "10000000000000000000"
}
```

**Response:**

```json
{
    "operationId": "1234567890",
    "memo": "99...",
    "status": "registered"
}
```

### `POST /api/smart-accounts/send-minting-payment`

Send XRPL payment to trigger minting.

**Request:**

```json
{
    "lots": 1
}
```

### `POST /api/smart-accounts/send-betting-payment`

Send XRPL payment to trigger betting.

**Request:**

```json
{
    "operationId": "1234567890",
    "xrplAddress": "r..."
}
```

### `GET /api/smart-accounts/status/:operationId`

Check status of a smart account operation.

### `GET /api/smart-accounts/personal-account/:xrplAddress`

Get personal account address for an XRPL address.

## Flow Examples

### Minting Flow

1. User calls `POST /api/smart-accounts/send-minting-payment` with `lots: 1`
2. Backend creates minting instruction and sends XRPL payment
3. Smart account processes the payment and mints FXRP to user's personal account

### Betting Flow

1. User calls `POST /api/smart-accounts/register-betting` to register instruction
2. User funds their personal account with FXRP and gas
3. User calls `POST /api/smart-accounts/send-betting-payment` with operation ID
4. Backend sends XRPL payment with registered memo
5. Smart account processes payment and places bet automatically

## Configuration

Required environment variables:

- `XRPL_SECRET` - XRPL wallet secret for sending payments
- `PRIVATE_KEY` - Flare private key for registering instructions

## Notes

- Personal accounts are created automatically on first use
- Instructions must be registered before sending payments
- Gas (C2FLR) must be available in personal account for operations
- FXRP must be approved and available in personal account for betting
