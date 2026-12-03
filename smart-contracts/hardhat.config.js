require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

const ganacheChainId = Number(process.env.GANACHE_CHAIN_ID || 1337);
const localhostChainId = Number(process.env.LOCALHOST_CHAIN_ID || 31337);
const ganacheRpcUrl = process.env.GANACHE_RPC_URL || "http://127.0.0.1:7545";
const localhostRpcUrl = process.env.LOCALHOST_RPC_URL || "http://127.0.0.1:8545";
const sepoliaRpcUrl = process.env.SEPOLIA_RPC_URL || process.env.RPC_URL;
const ganacheAccounts =
  process.env.GANACHE_USE_PRIVATE_KEY === "true" && process.env.PRIVATE_KEY
    ? [process.env.PRIVATE_KEY]
    : "remote";
const deployerAccount = process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : [];

module.exports = {
  solidity: {
    version: "0.8.24",
    settings: {
      evmVersion: "paris",
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },
  networks: {
    ganache: {
      url: ganacheRpcUrl,
      chainId: ganacheChainId,
      accounts: ganacheAccounts,
    },
    localhost: {
      url: localhostRpcUrl,
      chainId: localhostChainId,
      accounts: ganacheAccounts,
    },
    ...(sepoliaRpcUrl
      ? {
          sepolia: {
            url: sepoliaRpcUrl,
            chainId: 11155111,
            accounts: deployerAccount,
          },
        }
      : {}),
  }
};
