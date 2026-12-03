const { ethers } = require("ethers");
require("dotenv").config();
const { getGanacheProvider } = require("../services/ganacheProvider");

const DAO = require("../../smart-contracts/artifacts/contracts/DAO.sol/DAO.json");
const SkillToken = require("../../smart-contracts/artifacts/contracts/SkillToken.sol/SkillToken.json");
const Certificate = require("../../smart-contracts/artifacts/contracts/Certificate.sol/Certificate.json");

const provider = getGanacheProvider();

const createContract = (address, abi, label) => {
  if (!address || !ethers.isAddress(address)) {
    console.warn(`[BLOCKCHAIN] ${label} contract address is missing or invalid. Contract disabled.`);
    return null;
  }

  try {
    const contract = new ethers.Contract(address, abi, provider);
    contract.removeAllListeners?.();
    console.log(`[BLOCKCHAIN] ${label} contract configured: ${address}`);
    return contract;
  } catch (error) {
    console.error(`[BLOCKCHAIN] Failed to configure ${label} contract:`, error?.message || error);
    return null;
  }
};

const dao = createContract(process.env.DAO_ADDRESS, DAO.abi, "DAO");
const token = createContract(process.env.TOKEN_ADDRESS || process.env.NFT_ADDRESS, SkillToken.abi, "SkillToken");
const certificate = createContract(process.env.CERT_ADDRESS || process.env.CERTIFICATE_ADDRESS, Certificate.abi, "Certificate");

module.exports = {
  provider,
  dao,
  token,
  certificate,
};
