const crypto = require("crypto");
const createProjectHash = (payload) => {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex");
};

const mintProjectNFT = async ({ ownerWallet, metadataUri }) => {
  return {
    skipped: true,
    txHash: null,
    ownerWallet,
    metadataUri,
    reason: "Server-side NFT minting is disabled. Mint from the connected MetaMask wallet in the client.",
  };
};

module.exports = {
  createProjectHash,
  mintProjectNFT,
};
