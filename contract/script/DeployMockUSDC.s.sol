// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "forge-std/Script.sol";
import "../src/MockUSDC.sol";

/// @notice Deploy MockUSDC and mint test tokens
///
/// Usage:
///   source .env
///   forge script script/DeployMockUSDC.s.sol \
///     --chain polkadot-testnet \
///     --rpc-url https://eth-rpc-testnet.polkadot.io \
///     --private-key $PRIVATE_KEY \
///     --broadcast

contract DeployMockUSDC is Script {
    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(pk);

        vm.startBroadcast(pk);

        // Deploy MockUSDC
        MockUSDC usdc = new MockUSDC();
        console.log("MockUSDC deployed:", address(usdc));

        // Mint 10,000,000 USDC to deployer (for funding pools)
        usdc.mint(deployer, 10_000_000 * 1e6);
        console.log("Minted 10M USDC to deployer:", deployer);

        vm.stopBroadcast();

        console.log("");
        console.log("=== NEXT STEPS ===");
        console.log("1. Copy MockUSDC address into backend/.env as USDC_ADDRESS");
        console.log("2. Mint USDC to test users:");
        console.log("   cast send <USDC_ADDRESS> 'mint(address,uint256)' <USER> 100000000000 \\");
        console.log("     --chain polkadot-testnet --rpc-url https://eth-rpc-testnet.polkadot.io --private-key $PRIVATE_KEY");
        console.log("");
        console.log("3. To re-deploy Vault and Pool with the real USDC address:");
        console.log("   Update Deploy.s.sol with this USDC address and re-run");
    }
}
