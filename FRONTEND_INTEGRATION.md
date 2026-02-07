# Frontend Integration Guide

## Quick Implementation (Recommended for Hackathon)

### Step 1: Update Frontend to Call Backend API

```typescript
// frontend/app/mint/page.tsx
const handleMint = async () => {
    // Step 1: Reserve collateral via API
    const response = await fetch("/api/mint/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            amountXRP: xrpAmount,
            userAddress: address,
        }),
    });

    const data = await response.json();

    // Show payment instructions
    setPaymentInstructions({
        address: data.paymentAddress,
        reference: data.paymentReference,
        amount: data.amountXRP,
    });

    // Poll for status
    pollMintingStatus(data.reservationId);
};
```

### Step 2: Show Payment Instructions

```typescript
{paymentInstructions && (
  <div className="mt-4 p-4 bg-yellow-50 rounded">
    <h3>Step 2: Send XRP Payment</h3>
    <p>Send {paymentInstructions.amount} XRP to:</p>
    <p className="font-mono">{paymentInstructions.address}</p>
    <p>Memo/Reference:</p>
    <p className="font-mono text-xs break-all">{paymentInstructions.reference}</p>
    <a
      href={`https://xaman.app/send?address=${paymentInstructions.address}&amount=${paymentInstructions.amount}&memo=${paymentInstructions.reference}`}
      target="_blank"
      className="mt-2 inline-block bg-blue-600 text-white px-4 py-2 rounded"
    >
      Open in Xaman Wallet
    </a>
  </div>
)}
```

### Step 3: Poll Status

```typescript
const pollMintingStatus = async (reservationId: number) => {
    const interval = setInterval(async () => {
        const response = await fetch(`/api/mint/status/${reservationId}`);
        const status = await response.json();

        setConfirmations({
            step1: status.step1,
            step2: status.step2,
            step3: status.step3,
        });

        if (status.status === "completed" || status.status === "failed") {
            clearInterval(interval);
        }
    }, 5000); // Poll every 5 seconds
};
```

## Alternative: Simple Backend (Express.js)

Create `backend/server.js`:

```javascript
const express = require("express");
const { exec } = require("child_process");

const app = express();
app.use(express.json());

// Store reservations in memory (use DB in production)
const reservations = new Map();

app.post("/api/mint/initiate", async (req, res) => {
    const { amountXRP, userAddress } = req.body;

    // Call reserveCollateral script
    exec(`npx hardhat run scripts/fassets/reserveCollateral.ts --network coston2`, (error, stdout, stderr) => {
        // Parse output to get reservation details
        // Store in reservations map
        // Return payment instructions
    });
});

app.get("/api/mint/status/:id", (req, res) => {
    const reservation = reservations.get(req.params.id);
    res.json(reservation);
});

app.listen(3001);
```
