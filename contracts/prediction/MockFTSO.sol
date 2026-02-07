// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

/**
 * @title MockFTSO
 * @notice Simulates FTSO price feeds for testing
 */
contract MockFTSO {
    mapping(string => uint256) public prices;
    mapping(string => uint256) public decimals;

    constructor() {
        // Defaults
        decimals["BTC"] = 2;
        decimals["ETH"] = 2;
    }

    function setPrice(string memory symbol, uint256 price) external {
        prices[symbol] = price;
    }

    function setDecimals(string memory symbol, uint256 _decimals) external {
        decimals[symbol] = _decimals;
    }

    function getCurrentPrice(string memory symbol) external view returns (uint256 price, uint256 _decimals) {
        return (prices[symbol], decimals[symbol]);
    }
}
