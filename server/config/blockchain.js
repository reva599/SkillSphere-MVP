const { ethers } = require("ethers");
require("dotenv").config();
const { getGanacheProvider } = require("../services/ganacheProvider");
const { DAO_ABI, SKILL_TOKEN_ABI, CERTIFICATE_ABI } = require("./contractAbis");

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

const dao = createContract(process.env.DAO_ADDRESS, DAO_ABI, "DAO");
const token = createContract(process.env.TOKEN_ADDRESS || process.env.NFT_ADDRESS, SKILL_TOKEN_ABI, "SkillToken");
const certificate = createContract(process.env.CERT_ADDRESS || process.env.CERTIFICATE_ADDRESS, CERTIFICATE_ABI, "Certificate");

module.exports = {
  provider,
  dao,
  token,
  certificate,
};
