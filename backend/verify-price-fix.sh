#!/bin/bash
# Script to verify the price fix is working

echo "🔍 Verifying BTC Price Fix..."
echo ""

# Test 1: CoinGecko API
echo "1️⃣ Testing CoinGecko API directly..."
node test-coingecko-simple.js
COINGECKO_STATUS=$?

echo ""
echo "2️⃣ Testing backend API endpoint..."
API_RESPONSE=$(curl -s http://localhost:3001/api/ftso/btc-current-price 2>&1)
if echo "$API_RESPONSE" | grep -q "price"; then
    PRICE=$(echo "$API_RESPONSE" | grep -o '"price":[0-9.]*' | cut -d':' -f2)
    SOURCE=$(echo "$API_RESPONSE" | grep -o '"source":"[^"]*"' | cut -d'"' -f4)
    echo "   ✓ API is working!"
    echo "   Price: \$$PRICE"
    echo "   Source: $SOURCE"
    
    # Check if price is reasonable (not $65,000)
    if (( $(echo "$PRICE > 69000" | bc -l) )); then
        echo "   ✅ Price looks correct (not the old $65,000 value)"
    else
        echo "   ⚠️  Price might still be using old value"
    fi
else
    echo "   ✗ API endpoint not found or server needs restart"
    echo "   Response: $API_RESPONSE"
fi

echo ""
echo "3️⃣ Summary:"
if [ $COINGECKO_STATUS -eq 0 ]; then
    echo "   ✅ CoinGecko API is working"
else
    echo "   ✗ CoinGecko API test failed"
fi

echo ""
echo "💡 If the API test failed, make sure to:"
echo "   1. Stop the backend server (Ctrl+C)"
echo "   2. Restart it: npm start (or node server.js)"
echo "   3. Run this script again"

