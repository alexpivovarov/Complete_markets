// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

// Interface for FTSO Mock or Real Consumer
interface IFTSO {
    function getCurrentPrice(string memory symbol) external view returns (uint256, uint256);
}

/**
 * @title PredictionMarket
 * @notice A binary prediction market (YES/NO) resolved by FTSO
 * @dev Implements the interface expected by SimpleSwap
 */
contract PredictionMarket is Ownable {
    
    // Outcome Tokens (Internal Accounting for MVP)
    mapping(address => uint256) public yesBalances;
    mapping(address => uint256) public noBalances;
    
    // Market State
    string public symbol;       // e.g., "BTC"
    uint256 public targetPrice; // e.g., 100,000 * 10^decimals
    uint256 public expiration;  // timestamp
    bool public resolved;
    bool public outcome;        // true = YES wins, false = NO wins
    
    IERC20 public immutable collateralToken;
    IFTSO public oracle;
    
    // Whitelisted Swap Contract (The Multiverse!)
    address public multiverseSwap;
    
    event MarketCreated(string symbol, uint256 targetPrice, uint256 expiration);
    event MarketResolved(bool outcome, uint256 price);
    event SharesMinted(address indexed user, uint256 amount);
    event SharesBurned(address indexed user, uint256 amount);
    
    constructor(
        address _collateralToken,
        address _oracle,
        string memory _symbol,
        uint256 _targetPrice,
        uint256 _expiration
    ) Ownable(msg.sender) {
        collateralToken = IERC20(_collateralToken);
        oracle = IFTSO(_oracle);
        symbol = _symbol;
        targetPrice = _targetPrice;
        expiration = _expiration;
        
        emit MarketCreated(_symbol, _targetPrice, _expiration);
    }
    
    function setMultiverseSwap(address _swap) external onlyOwner {
        multiverseSwap = _swap;
    }
    
    modifier onlySwapOrUser() {
        require(msg.sender == multiverseSwap || msg.sender == tx.origin, "Unauthorized");
        _;
    }

    /**
     * @notice Deposit collateral to mint YES + NO shares
     * @param amount Amount of collateral to deposit
     */
    function mintPairs(uint256 amount) external {
        require(!resolved, "Market already resolved");
        
        // Transfer collateral from user
        require(collateralToken.transferFrom(msg.sender, address(this), amount), "Transfer failed");
        
        // Mint 1 YES + 1 NO per 1 Collateral
        yesBalances[msg.sender] += amount;
        noBalances[msg.sender] += amount;
        
        emit SharesMinted(msg.sender, amount);
    }
    
    /**
     * @notice Burn YES + NO shares to get back collateral
     */
    function redeemPairs(uint256 amount) external {
        require(yesBalances[msg.sender] >= amount, "Insufficient YES");
        require(noBalances[msg.sender] >= amount, "Insufficient NO");
        
        yesBalances[msg.sender] -= amount;
        noBalances[msg.sender] -= amount;
        
        require(collateralToken.transfer(msg.sender, amount), "Transfer failed");
        
        emit SharesBurned(msg.sender, amount);
    }
    
    /**
     * @notice Called by MultiverseSwap to move positions
     */
    function burnSharesFor(address user, uint256 amount, bool isYes) external {
        require(msg.sender == multiverseSwap, "Only Multiverse Swap");
        
        if (isYes) {
            require(yesBalances[user] >= amount, "Insufficient YES");
            yesBalances[user] -= amount;
        } else {
            require(noBalances[user] >= amount, "Insufficient NO");
            noBalances[user] -= amount;
        }
    }

    /**
     * @notice Called by MultiverseSwap to move positions
     */
    function mintSharesFor(address user, uint256 amount, bool isYes) external {
        require(msg.sender == multiverseSwap, "Only Multiverse Swap");
        // NOTE: This mints unbacked shares temporarily! 
        // Logic: Swap contract ensures it burns from Market A before minting on Market B.
        // Assuming Market A and Market B share the same collateral pool logic in a real system.
        // In this isolated MVP, this is a "Multiverse" magic where checking total supply matches collateral 
        // across the *ecosystem* is complex. 
        // For MVP: We trust SimpleSwap to maintain solvency (1 burned elsewhere = 1 minted here).
        
        if (isYes) {
            yesBalances[user] += amount;
        } else {
            noBalances[user] += amount;
        }
    }
    
    /**
     * @notice Resolve the market using FTSO price
     */
    function resolveValues() external {
        require(!resolved, "Already resolved");
        require(block.timestamp >= expiration, "Not expired yet");
        
        (uint256 price, ) = oracle.getCurrentPrice(symbol);
        
        if (price >= targetPrice) {
            outcome = true; // YES wins
        } else {
            outcome = false; // NO wins
        }
        
        resolved = true;
        emit MarketResolved(outcome, price);
    }
    
    /**
     * @notice Winners claim collateral
     */
    function claim() external {
        require(resolved, "Not resolved");
        
        uint256 payout = 0;
        
        if (outcome) {
            // YES won
            payout = yesBalances[msg.sender];
            yesBalances[msg.sender] = 0;
            // Burn losing shares to clean up (optional)
            noBalances[msg.sender] = 0; 
        } else {
            // NO won
            payout = noBalances[msg.sender];
            noBalances[msg.sender] = 0;
            yesBalances[msg.sender] = 0;
        }
        
        if (payout > 0) {
            require(collateralToken.transfer(msg.sender, payout), "Transfer failed");
        }
    }
    
    // View Functions for SimpleSwap
    function getMyPosition(address user) external view returns (uint256 yes, uint256 no) {
        return (yesBalances[user], noBalances[user]);
    }

    // ==========================================
    // AMM Logic (Single-Sided Betting)
    // ==========================================

    /**
     * @notice Add Liquidity to the internal pool to enable swapping
     * @dev Just donates the tokens to the contract address for MVP
     */
    function addLiquidity(uint256 amount) external {
        require(!resolved, "Market already resolved");
        
        // Transfer collateral
        require(collateralToken.transferFrom(msg.sender, address(this), amount), "Transfer failed");
        
        // Mint Pairs directly to the Contract (The Pool)
        yesBalances[address(this)] += amount;
        noBalances[address(this)] += amount;
        
        emit SharesMinted(address(this), amount);
    }

    /**
     * @notice Buy a specific outcome directly with collateral
     * @param isYes true = Buy YES, false = Buy NO
     * @param investmentAmount Amount of collateral to invest
     * @param minOutcomeTokens Minimum amount of tokens to receive (slippage protection)
     */
    function buy(bool isYes, uint256 investmentAmount, uint256 minOutcomeTokens) external {
        require(!resolved, "Resolved");
        require(investmentAmount > 0, "Inv > 0");
        
        // 1. Transfer Collateral & Mint Pairs
        require(collateralToken.transferFrom(msg.sender, address(this), investmentAmount), "Transfer failed");

        // Mint pairs to user temporarily (logic-wise, we just update internal balances)
        // User gets +Invest YES and +Invest NO
        yesBalances[msg.sender] += investmentAmount;
        noBalances[msg.sender] += investmentAmount;
        
        // 2. AMM Swap: Sell the unwanted side to the Pool to buy more of the wanted side
        uint256 amountIn = investmentAmount;
        uint256 reserveIn;
        uint256 reserveOut;
        
        if (isYes) {
            // User wants YES. Sell NO.
            // Pool Reserves (owned by contract)
            reserveIn = noBalances[address(this)];
            reserveOut = yesBalances[address(this)];
            
            require(reserveIn > 0 && reserveOut > 0, "No Liquidity");
            
            uint256 amountOut = getAmountOut(amountIn, reserveIn, reserveOut);
            
            // Execute Swap
            noBalances[msg.sender] -= amountIn;       // User gives NO
            noBalances[address(this)] += amountIn;    // Pool gets NO
            
            yesBalances[address(this)] -= amountOut;  // Pool gives YES
            yesBalances[msg.sender] += amountOut;     // User gets YES
            
            require((investmentAmount + amountOut) >= minOutcomeTokens, "Slippage");
            emit SharesMinted(msg.sender, amountOut); // Emit event for the *extra* shares
        } else {
            // User wants NO. Sell YES.
            reserveIn = yesBalances[address(this)];
            reserveOut = noBalances[address(this)];
            
            require(reserveIn > 0 && reserveOut > 0, "No Liquidity");
            
            uint256 amountOut = getAmountOut(amountIn, reserveIn, reserveOut);
            
            // Execute Swap
            yesBalances[msg.sender] -= amountIn;      // User gives YES
            yesBalances[address(this)] += amountIn;   // Pool gets YES
            
            noBalances[address(this)] -= amountOut;   // Pool gives NO
            noBalances[msg.sender] += amountOut;      // User gets NO
            
            require((investmentAmount + amountOut) >= minOutcomeTokens, "Slippage");
            emit SharesMinted(msg.sender, amountOut);
        }
    }
    
    /**
     * @notice Sell outcome tokens back for collateral
     * Splits tokens: swap half for opposite side, burn resulting pairs
     * @param isYes true = Sell YES, false = Sell NO  
     * @param amountToSell Amount of outcome tokens to sell
     * @param minCollateralOut Minimum collateral to receive (slippage protection)
     */
    function sell(bool isYes, uint256 amountToSell, uint256 minCollateralOut) external {
        require(!resolved, "Resolved");
        require(amountToSell > 0, "Amount > 0");
        
        if (isYes) {
            // Selling YES tokens
            require(yesBalances[msg.sender] >= amountToSell, "Insufficient YES");
            
            uint256 reserveYes = yesBalances[address(this)];
            uint256 reserveNo = noBalances[address(this)];
            
            require(reserveYes > 0 && reserveNo > 0, "No Liquidity");
            
            // Calculate optimal split: how much to swap vs keep
            // Simplified: swap approximately half, keep half to match
            uint256 yesToSwap = amountToSell / 2;
            uint256 yesToKeep = amountToSell - yesToSwap;
            
            // Swap YES for NO
            uint256 noReceived = getAmountOut(yesToSwap, reserveYes, reserveNo);
            
            // Execute swap
            yesBalances[msg.sender] -= yesToSwap;
            yesBalances[address(this)] += yesToSwap;
            noBalances[address(this)] -= noReceived;
            noBalances[msg.sender] += noReceived;
            
            // Burn pairs: min of what we kept and what we received
            uint256 pairsToBurn = yesToKeep < noReceived ? yesToKeep : noReceived;
            
            // Deduct the pairs from user
            yesBalances[msg.sender] -= pairsToBurn;
            noBalances[msg.sender] -= pairsToBurn;
            
            require(pairsToBurn >= minCollateralOut, "Slippage");
            require(collateralToken.transfer(msg.sender, pairsToBurn), "Transfer failed");
            
            emit SharesBurned(msg.sender, pairsToBurn);
        } else {
            // Selling NO tokens
            require(noBalances[msg.sender] >= amountToSell, "Insufficient NO");
            
            uint256 reserveNo = noBalances[address(this)];
            uint256 reserveYes = yesBalances[address(this)];
            
            require(reserveNo > 0 && reserveYes > 0, "No Liquidity");
            
            // Calculate optimal split
            uint256 noToSwap = amountToSell / 2;
            uint256 noToKeep = amountToSell - noToSwap;
            
            // Swap NO for YES
            uint256 yesReceived = getAmountOut(noToSwap, reserveNo, reserveYes);
            
            // Execute swap
            noBalances[msg.sender] -= noToSwap;
            noBalances[address(this)] += noToSwap;
            yesBalances[address(this)] -= yesReceived;
            yesBalances[msg.sender] += yesReceived;
            
            // Burn pairs
            uint256 pairsToBurn = noToKeep < yesReceived ? noToKeep : yesReceived;
            
            yesBalances[msg.sender] -= pairsToBurn;
            noBalances[msg.sender] -= pairsToBurn;
            
            require(pairsToBurn >= minCollateralOut, "Slippage");
            require(collateralToken.transfer(msg.sender, pairsToBurn), "Transfer failed");
            
            emit SharesBurned(msg.sender, pairsToBurn);
        }
    }
    
    /**
     * @notice Uniswap V2 Style Constant Product AMM (x * y = k)
     */
    function getAmountOut(uint256 amountIn, uint256 reserveIn, uint256 reserveOut) public pure returns (uint256 amountOut) {
        require(amountIn > 0, "IN_0");
        require(reserveIn > 0 && reserveOut > 0, "RES_0");
        
        uint256 amountInWithFee = amountIn * 997; // 0.3% fee
        uint256 numerator = amountInWithFee * reserveOut;
        uint256 denominator = (reserveIn * 1000) + amountInWithFee;
        
        amountOut = numerator / denominator;
    }
}
