const { ethers } = require("hardhat");

async function main() {
  const [owner, user] = await ethers.getSigners();

  const nft = await ethers.getContractAt(
    "SkillNFT",
    "0x5FbDB2315678afecb367f032d93F642f64180aa3"
  );

  const tx = await nft.mintNFT(user.address);
  await tx.wait();

  console.log("NFT minted to:", user.address);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
