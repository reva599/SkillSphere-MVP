const { ethers } = require("ethers");
const { provider, certificate } = require("../config/blockchain");
const { withTimeout } = require("./ganacheProvider");

const CONFIRMATION_TIMEOUT_MS = Number(process.env.CERTIFICATE_TX_TIMEOUT_MS) || 60000;
const EXPECTED_CHAIN_ID = Number(process.env.CHAIN_ID || process.env.GANACHE_CHAIN_ID || 1337);
const BLOCKCHAIN_NETWORK = process.env.BLOCKCHAIN_NETWORK || `chain ${EXPECTED_CHAIN_ID}`;

const createBlockchainError = (code, message, details = {}) => {
  const error = new Error(message);
  error.code = code;
  Object.assign(error, details);
  return error;
};

const normalizeBlockchainError = (error) => {
  const code = String(error?.code || error?.info?.error?.code || "").toUpperCase();
  const message = String(error?.shortMessage || error?.reason || error?.message || "");
  const lowerMessage = message.toLowerCase();

  if (
    code.includes("INSUFFICIENT_FUNDS") ||
    lowerMessage.includes("insufficient funds") ||
    lowerMessage.includes("intrinsic transaction cost")
  ) {
    return createBlockchainError(
      "INSUFFICIENT_FUNDS",
      "Admin wallet has insufficient ETH for gas fees.",
      { cause: error }
    );
  }

  if (
    code.includes("NETWORK_ERROR") ||
    code.includes("ECONNREFUSED") ||
    lowerMessage.includes("network") ||
    lowerMessage.includes("missing response") ||
    lowerMessage.includes("could not coalesce error")
  ) {
    return createBlockchainError(
      "NETWORK_ERROR",
      "Blockchain RPC is unavailable. Check the configured network.",
      { cause: error }
    );
  }

  if (code.includes("TIMEOUT") || lowerMessage.includes("timed out") || lowerMessage.includes("timeout")) {
    return createBlockchainError(
      "TIMEOUT",
      "Blockchain transaction timed out. Check the network and try again.",
      { cause: error }
    );
  }

  if (code.includes("ACTION_REJECTED")) {
    return createBlockchainError("TRANSACTION_REJECTED", "Certificate blockchain transaction was rejected.", {
      cause: error,
    });
  }

  return error;
};

const toBytes32Hash = (hash) => {
  const value = String(hash || "").trim();
  if (/^0x[a-fA-F0-9]{64}$/.test(value)) return value;
  if (/^[a-fA-F0-9]{64}$/.test(value)) return `0x${value}`;
  return ethers.keccak256(ethers.toUtf8Bytes(value));
};

const getCertificateSigner = () => {
  if (!process.env.PRIVATE_KEY) {
    const error = new Error("PRIVATE_KEY is not configured for certificate blockchain signing.");
    error.code = "SIGNER_NOT_CONFIGURED";
    throw error;
  }

  if (!certificate) {
    const error = new Error("Certificate contract is not configured.");
    error.code = "CERTIFICATE_CONTRACT_NOT_CONFIGURED";
    throw error;
  }

  return new ethers.Wallet(process.env.PRIVATE_KEY, provider);
};

const assertExpectedChain = async () => {
  const network = await withTimeout(provider.getNetwork(), "Certificate chain check");
  const actualChainId = Number(network.chainId);

  if (EXPECTED_CHAIN_ID && actualChainId !== EXPECTED_CHAIN_ID) {
    throw createBlockchainError(
      "CHAIN_ID_MISMATCH",
      `Backend is connected to chain ${actualChainId}, but expected ${BLOCKCHAIN_NETWORK} (${EXPECTED_CHAIN_ID}).`,
      { actualChainId, expectedChainId: EXPECTED_CHAIN_ID }
    );
  }

  return actualChainId;
};

const assertContractDeployed = async () => {
  const address = await certificate.getAddress();
  const code = await withTimeout(provider.getCode(address), "Certificate contract code check");

  if (!code || code === "0x") {
    throw createBlockchainError(
      "CERTIFICATE_CONTRACT_NOT_DEPLOYED",
      "Certificate contract is not deployed on the configured network.",
      { contractAddress: address }
    );
  }

  return address;
};

const getEstimatedGasCost = async (gasLimit) => {
  const feeData = await withTimeout(provider.getFeeData(), "Certificate fee data check");
  const gasPrice = feeData.gasPrice || feeData.maxFeePerGas || ethers.parseUnits("20", "gwei");
  return {
    gasPrice,
    estimatedCost: gasLimit * gasPrice,
  };
};

const assertAdminWalletCanPayGas = async ({ signer, gasLimit }) => {
  const walletAddress = await signer.getAddress();
  const balance = await withTimeout(provider.getBalance(walletAddress), "Admin wallet balance check");
  const { gasPrice, estimatedCost } = await getEstimatedGasCost(gasLimit);

  if (balance < estimatedCost) {
    throw createBlockchainError(
      "INSUFFICIENT_FUNDS",
      "Admin wallet has insufficient ETH for gas fees.",
      {
        walletAddress,
        balance: balance.toString(),
        required: estimatedCost.toString(),
        balanceEth: ethers.formatEther(balance),
        requiredEth: ethers.formatEther(estimatedCost),
        gasLimit: gasLimit.toString(),
        gasPrice: gasPrice.toString(),
      }
    );
  }

  return { walletAddress, balance, gasPrice, estimatedCost };
};

const getReceiptHash = (tx, receipt) => receipt?.hash || receipt?.transactionHash || tx?.hash || "";

const parseTokenId = (receipt) => {
  if (!receipt?.logs?.length || !certificate?.interface) return null;

  for (const log of receipt.logs) {
    try {
      const parsed = certificate.interface.parseLog(log);
      const tokenId = parsed?.args?.tokenId ?? parsed?.args?.[1];
      if (tokenId !== undefined && tokenId !== null) return tokenId.toString();
    } catch {
      // Ignore logs emitted by other contracts.
    }
  }

  return null;
};

const hasContractFunction = (contract, name) => {
  try {
    return Boolean(contract?.interface?.getFunction(name));
  } catch {
    return false;
  }
};

const storeCertificateOnChain = async ({ verificationHash, recipientWallet, tokenURI }) => {
  const signer = getCertificateSigner();
  const contract = certificate.connect(signer);
  const bytes32Hash = toBytes32Hash(verificationHash);
  const mintTo = ethers.isAddress(recipientWallet || "") ? recipientWallet : await signer.getAddress();

  let tx;
  try {
    await assertExpectedChain();
    await assertContractDeployed();

    let gasLimit;
    if (hasContractFunction(contract, "mintCertificate")) {
      gasLimit = await withTimeout(
        contract.mintCertificate.estimateGas(mintTo, bytes32Hash, tokenURI || ""),
        "Certificate mint gas estimation"
      );
      await assertAdminWalletCanPayGas({ signer, gasLimit });
      tx = await contract.mintCertificate(mintTo, bytes32Hash, tokenURI || "", { gasLimit });
    } else {
      gasLimit = await withTimeout(
        contract.storeCertificate.estimateGas(bytes32Hash),
        "Certificate store gas estimation"
      );
      await assertAdminWalletCanPayGas({ signer, gasLimit });
      tx = await contract.storeCertificate(bytes32Hash, { gasLimit });
    }
  } catch (error) {
    throw normalizeBlockchainError(error);
  }

  if (!tx?.hash || typeof tx.wait !== "function") {
    const error = new Error("Certificate contract did not return a valid transaction object.");
    error.code = "INVALID_TRANSACTION";
    throw error;
  }

  console.log("Transaction Hash:", tx.hash);

  let receipt;
  try {
    receipt = await withTimeout(tx.wait(), "Certificate blockchain confirmation", CONFIRMATION_TIMEOUT_MS);
  } catch (error) {
    throw normalizeBlockchainError(error);
  }
  if (!receipt) {
    const error = new Error("Certificate transaction receipt was null.");
    error.code = "NULL_RECEIPT";
    throw error;
  }

  if (receipt.status === 0) {
    const error = new Error("Certificate blockchain transaction failed.");
    error.code = "TRANSACTION_FAILED";
    error.receipt = receipt;
    throw error;
  }

  return {
    txHash: getReceiptHash(tx, receipt),
    blockNumber: receipt.blockNumber,
    tokenId: parseTokenId(receipt),
    verificationHash: bytes32Hash,
    receipt,
  };
};

module.exports = {
  storeCertificateOnChain,
  toBytes32Hash,
  normalizeBlockchainError,
};
