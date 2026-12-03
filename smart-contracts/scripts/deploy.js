const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

function writeClientAddressFiles(addresses) {
  const contractsDir = path.join(__dirname, "../../client/src/contracts");
  const jsPath = path.join(contractsDir, "addresses.js");
  const jsonPath = path.join(contractsDir, "addresses.json");
  const legacyPath = path.join(contractsDir, "contract-address.json");

  const jsExport = {
    SkillToken: addresses.TOKEN,
    SkillNFT: addresses.NFT,
    DAO: addresses.DAO,
    Certificate: addresses.CERTIFICATE,
    Crowdfunding: addresses.CROWDFUNDING,
  };

  fs.writeFileSync(
    jsPath,
    `export const CONTRACT_ADDRESSES = ${JSON.stringify(jsExport, null, 2)};\n`
  );
  fs.writeFileSync(jsonPath, `${JSON.stringify(addresses, null, 2)}\n`);
  fs.writeFileSync(legacyPath, `${JSON.stringify(addresses, null, 2)}\n`);
}

function writeServerEnvironment(addresses, chainId) {
  const envPath = path.join(__dirname, "../../server/.env");
  const values = {
    CHAIN_ID: String(chainId),
    NFT_ADDRESS: addresses.NFT,
    TOKEN_ADDRESS: addresses.TOKEN,
    DAO_ADDRESS: addresses.DAO,
    CERTIFICATE_ADDRESS: addresses.CERTIFICATE,
    CERT_ADDRESS: addresses.CERTIFICATE,
    CROWDFUNDING_ADDRESS: addresses.CROWDFUNDING,
  };
  const keys = new Set(Object.keys(values));
  const lines = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8").split(/\r?\n/) : [];
  const preserved = lines.filter((line) => {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/);
    return !match || !keys.has(match[1]);
  });
  while (preserved.length && preserved[preserved.length - 1] === "") preserved.pop();
  preserved.push(...Object.entries(values).map(([key, value]) => `${key}=${value}`));
  fs.writeFileSync(envPath, `${preserved.join("\n")}\n`);
}

async function main() {
  const network = await hre.ethers.provider.getNetwork();
  const [deployer] = await hre.ethers.getSigners();
  const balance = await hre.ethers.provider.getBalance(deployer.address);

  if (balance === 0n) {
    throw new Error(
      `Deployment wallet ${deployer.address} has no ETH on chain ${network.chainId}. Fund it with test ETH before deploying.`
    );
  }

  console.log("Deploying SkillSphere contracts...");
  console.log("Network chain ID:", network.chainId.toString());
  console.log("Deploying with account:", deployer.address);

  const SkillToken = await hre.ethers.getContractFactory("SkillToken");
  const token = await SkillToken.deploy();
  await token.waitForDeployment();
  const tokenAddress = await token.getAddress();
  console.log("SkillToken:", tokenAddress);

  const SkillNFT = await hre.ethers.getContractFactory("SkillNFT");
  const nft = await SkillNFT.deploy();
  await nft.waitForDeployment();
  const nftAddress = await nft.getAddress();
  console.log("SkillNFT:", nftAddress);

  const DAO = await hre.ethers.getContractFactory("DAO");
  const dao = await DAO.deploy(tokenAddress); // Pass token address to DAO
  await dao.waitForDeployment();
  const daoAddress = await dao.getAddress();
  console.log("DAO:", daoAddress);

  const Certificate = await hre.ethers.getContractFactory("Certificate");
  const certificate = await Certificate.deploy();
  await certificate.waitForDeployment();
  const certificateAddress = await certificate.getAddress();
  console.log("Certificate:", certificateAddress);

  const Crowdfunding = await hre.ethers.getContractFactory("Crowdfunding");
  const crowdfunding = await Crowdfunding.deploy();
  await crowdfunding.waitForDeployment();
  const crowdfundingAddress = await crowdfunding.getAddress();
  console.log("Crowdfunding:", crowdfundingAddress);

  // Deploy EscrowFactory with deployer as initial arbiter
  const EscrowFactory = await hre.ethers.getContractFactory("EscrowFactory");
  const escrowFactory = await EscrowFactory.deploy(deployer.address);
  await escrowFactory.waitForDeployment();
  const escrowFactoryAddress = await escrowFactory.getAddress();
  console.log("EscrowFactory:", escrowFactoryAddress);

  const addresses = {
    NFT: nftAddress,
    TOKEN: tokenAddress,
    DAO: daoAddress,
    ESCROW_FACTORY: escrowFactoryAddress,
    CERTIFICATE: certificateAddress,
    CROWDFUNDING: crowdfundingAddress,
  };

  writeClientAddressFiles(addresses);
  writeServerEnvironment(addresses, network.chainId);
  console.log("Contract addresses written to client/src/contracts and server/.env");
}

main().catch((error) => {
  console.error("Deployment failed:", error);
  process.exitCode = 1;
});
