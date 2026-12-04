require("@nomicfoundation/hardhat-ethers");
require("dotenv").config();

const sepoliaRpcUrl = process.env.SEPOLIA_RPC_URL;
const privateKey = process.env.PRIVATE_KEY;

module.exports = {
  solidity: "0.8.24",
  networks: {
    ...(sepoliaRpcUrl
      ? {
          sepolia: {
            url: sepoliaRpcUrl,
            chainId: 11155111,
            accounts: privateKey ? [privateKey] : [],
          },
        }
      : {}),
  },
};
