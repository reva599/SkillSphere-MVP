const { ethers } = require("ethers");

const RPC_URL = process.env.RPC_URL || process.env.GANACHE_RPC_URL || "http://127.0.0.1:7545";
const GANACHE_RPC_URL = RPC_URL;
const DEFAULT_RETRIES = 3;
const RETRY_DELAY_MS = 800;
const RPC_TIMEOUT_MS = Number(process.env.RPC_TIMEOUT_MS) || 12000;

let provider;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const getGanacheProvider = () => {
  if (!provider) {
    provider = new ethers.JsonRpcProvider(RPC_URL, undefined, {
      staticNetwork: true,
    });
    provider.polling = true;
    provider.pollingInterval = 4000;
  }

  return provider;
};

const resetGanacheProvider = () => {
  try {
    provider?.removeAllListeners?.();
    provider?.destroy?.();
  } catch (error) {
    console.warn("[BLOCKCHAIN] Provider cleanup failed:", error?.message || error);
  }
  provider = null;
  return getGanacheProvider();
};

const withTimeout = (promise, label = "RPC request", timeoutMs = RPC_TIMEOUT_MS) => {
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      const error = new Error(`${label} timed out after ${timeoutMs}ms`);
      error.code = "TIMEOUT";
      reject(error);
    }, timeoutMs);
  });

  return Promise.race([promise, timeout]).finally(() => clearTimeout(timeoutId));
};

const isRetryableRpcError = (error) => {
  const message = String(error?.message || "");
  const code = String(error?.code || "");

  return (
    code === "TIMEOUT" ||
    code === "NETWORK_ERROR" ||
    code === "SERVER_ERROR" ||
    code === "ECONNREFUSED" ||
    message.includes("TIMEOUT") ||
    message.includes("timeout") ||
    message.includes("ECONNREFUSED") ||
    message.includes("network") ||
    message.includes("SERVER_ERROR") ||
    message.includes("missing response") ||
    message.includes("filter not found") ||
    message.includes("eth_getFilterChanges") ||
    message.includes("could not coalesce error")
  );
};

const withRpcRetry = async (operation, { retries = DEFAULT_RETRIES, label = "Ganache RPC request" } = {}) => {
  let lastError;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await withTimeout(operation(getGanacheProvider()), label);
    } catch (error) {
      lastError = error;
      const message = error?.message || String(error);
      const retryable = isRetryableRpcError(error);

      console.warn(`[BLOCKCHAIN] ${label} failed`, {
        attempt: attempt + 1,
        retries,
        message,
      });

      if (!retryable || attempt >= retries) break;
      resetGanacheProvider();
      await wait(RETRY_DELAY_MS * (attempt + 1));
    }
  }

  throw lastError;
};

const validateBlockchainEnvironment = () => {
  const required = ["RPC_URL", "PRIVATE_KEY", "DAO_ADDRESS", "CROWDFUNDING_ADDRESS", "CERTIFICATE_ADDRESS"];
  const status = {};

  for (const name of required) {
    status[name] = Boolean(process.env[name]);
  }

  if (!process.env.RPC_URL && process.env.GANACHE_RPC_URL) {
    console.warn("[BLOCKCHAIN] RPC_URL is not set. Using GANACHE_RPC_URL instead.");
  } else if (!process.env.RPC_URL) {
    console.warn("[BLOCKCHAIN] RPC_URL is not set. Falling back to http://127.0.0.1:7545.");
  }

  if (!process.env.PRIVATE_KEY) {
    console.warn("[BLOCKCHAIN] PRIVATE_KEY is not configured. Server-side signing is disabled.");
  }

  if (!process.env.DAO_ADDRESS || !ethers.isAddress(process.env.DAO_ADDRESS)) {
    console.warn("[DAO_EVENTS] DAO_ADDRESS is not configured or invalid. DAO sync will be disabled.");
    status.DAO_ADDRESS = false;
  }

  if (!process.env.CROWDFUNDING_ADDRESS || !ethers.isAddress(process.env.CROWDFUNDING_ADDRESS)) {
    console.warn("[CROWDFUNDING_EVENTS] CROWDFUNDING_ADDRESS is not configured or invalid. Crowdfunding sync will be disabled.");
    status.CROWDFUNDING_ADDRESS = false;
  }

  const certificateAddress = process.env.CERTIFICATE_ADDRESS || process.env.CERT_ADDRESS;
  if (!certificateAddress || !ethers.isAddress(certificateAddress)) {
    console.warn("[CERTIFICATE] CERTIFICATE_ADDRESS/CERT_ADDRESS is not configured or invalid. Certificate minting will fail.");
    status.CERTIFICATE_ADDRESS = false;
  }

  console.log("[BLOCKCHAIN] Environment validation complete:", status);
  return status;
};

const checkBlockchainHealth = async () => {
  try {
    const block = await withRpcRetry((activeProvider) => activeProvider.getBlockNumber(), {
      retries: 1,
      label: "Blockchain health check",
    });
    console.log("Blockchain connected:", block);
    return true;
  } catch (err) {
    console.error("Blockchain RPC failed:", err?.message || err);
    resetGanacheProvider();
    return false;
  }
};

module.exports = {
  GANACHE_RPC_URL,
  RPC_URL,
  getGanacheProvider,
  resetGanacheProvider,
  validateBlockchainEnvironment,
  checkBlockchainHealth,
  withTimeout,
  withRpcRetry,
};
