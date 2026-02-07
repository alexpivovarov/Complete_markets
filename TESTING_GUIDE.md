# Quick Testing Guide - Complete Markets

## Prerequisites Checklist

Before testing, make sure you have:

- [ ] **C2FLR for gas** (get from https://coston2-faucet.towolabs.com/)
- [ ] **FXRP tokens** (see "Get FXRP" section below)
- [ ] **`.env` file configured** with your `PRIVATE_KEY`

## Step 1: Get FXRP Tokens (If You Don't Have Any)

You need FXRP to use as collateral for bets. You have two options:

### Option A: Use Existing FXRP (if you already have some)

Skip to Step 2.

### Option B: Mint FXRP from XRP

Use the FAssets system to convert XRP → FXRP:

```bash
# 1. Reserve collateral
npx hardhat run scripts/fassets/reserveCollateral.ts --network coston2

# 2. Send XRP payment (use your XRPL testnet wallet)
# Update scripts/fassets/xrpPayment.ts with your payment reference

# 3. Execute minting
npx hardhat run scripts/fassets/executeMinting.ts --network coston2
```

**Note:** This is a 3-step process that takes a few minutes. See `scripts/fassets/README.md` for details.

## Step 2: Deploy Complete Markets Contract

```bash
npx hardhat run scripts/deploy_complete_markets.ts --network coston2
```

**What happens:**

- Deploys contract to Coston2 testnet
- Verifies on explorer
- Saves address to `scripts/completeMarkets/deploys.ts`

**Expected output:**

```
✅ CompleteMarkets deployed to: 0x...
📝 Deployed addresses saved to scripts/completeMarkets/deploys.ts
```

## Step 3: Create Your First Market

```bash
npx hardhat run scripts/completeMarkets/test_create_market.ts --network coston2
```

**What happens:**

- Creates a prediction market: "Will XRP price be > $0.60 in 24 hours?"
- Deploys Yes/No token contracts
- Returns a Market ID

**Expected output:**

```
🎉 Market created successfully!
   Market ID: 0
```

**⚠️ IMPORTANT:** Save the Market ID! You'll need it for the next steps.

## Step 4: Place a Bet

```bash
MARKET_ID=0 npx hardhat run scripts/completeMarkets/test_place_bet.ts --network coston2
```

Replace `0` with your actual Market ID from Step 3.

**What happens:**

- Checks your FXRP balance
- Approves FXRP spending
- Places a YES bet with 1 FXRP
- Mints YES tokens to your wallet

**Expected output:**

```
💰 FXRP Balance: 100.0
🎲 Placing bet: YES, 1.0 FXRP
✅ Bet placed successfully!
   YES Shares: 1.0
```

## Step 5: Resolve the Market

**Wait 24 hours** (or create a market with shorter resolution time), then:

```bash
MARKET_ID=0 npx hardhat run scripts/completeMarkets/test_resolve_market.ts --network coston2
```

**What happens:**

- Gets current XRP price from FTSO
- Compares to target price ($0.60)
- Resolves market (YES wins if price >= $0.60)

**Expected output:**

```
🔍 Current Price: $0.65
   Target Price: $0.60
🎉 Market resolved!
   Outcome: YES won ✅
```

## Quick Test (Short Resolution Time)

To test faster, modify `test_create_market.ts` to use a shorter resolution time:

```typescript
const resolutionTime = Math.floor(Date.now() / 1000) + 3600; // 1 hour instead of 24
```

Then you can test the full flow in 1 hour instead of 24!

## Troubleshooting

### "No FXRP balance"

- You need to mint FXRP first (see Step 1)
- Or check you're using the correct FXRP address

### "Market does not exist"

- Make sure you're using the correct Market ID
- Check the contract was deployed correctly

### "Insufficient funds for gas"

- Get more C2FLR from the faucet: https://coston2-faucet.towolabs.com/

### Transaction fails

- Check your `.env` has the correct `PRIVATE_KEY`
- Make sure you have enough C2FLR for gas
- Verify FXRP approval was successful

## View Your Transactions

After each step, you can view your transactions on the explorer:

- Coston2 Explorer: https://coston2-explorer.flare.network

Just copy the transaction hash from the output and search for it!

## Next: Test More Features

Once basic flow works:

1. Create markets for different assets (BTC, ETH)
2. Place bets on both YES and NO sides
3. Test with different bet amounts
4. Test redemption of winning shares
