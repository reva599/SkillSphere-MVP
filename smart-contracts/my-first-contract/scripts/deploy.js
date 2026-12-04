const hre = require("hardhat");

async function main() {
  if (!process.env.SEPOLIA_RPC_URL) {
    throw new Error("Set SEPOLIA_RPC_URL in smart-contracts/my-first-contract/.env.");
  }

  if (!process.env.PRIVATE_KEY) {
    throw new Error("Set PRIVATE_KEY to a Sepolia test wallet in .env.");
  }

  const network = await hre.ethers.provider.getNetwork();
  if (network.chainId !== 11155111n) {
    throw new Error(`Refusing deployment: expected Sepolia (11155111), got chain ${network.chainId}.`);
  }

  const [deployer] = await hre.ethers.getSigners();
  const balance = await hre.ethers.provider.getBalance(deployer.address);
  if (balance === 0n) {
    throw new Error("The deployer wallet has no Sepolia test ETH. Get test ETH before deploying.");
  }

  const contract = await hre.ethers.deployContract("MyFirstContract");
  await contract.waitForDeployment();

  console.log("MyFirstContract deployed to:", await contract.getAddress());
}

main().catch((error) => {
  console.error("Sepolia deployment failed:", error.message || error);
  process.exitCode = 1;
});
