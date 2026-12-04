import { ethers } from "ethers";

const defaultRpcUrl = import.meta.env.VITE_CHAIN_ID === "11155111"
  ? "https://ethereum-sepolia-rpc.publicnode.com"
  : "http://127.0.0.1:7545";

export const GANACHE_RPC_URL =
  import.meta.env.VITE_RPC_URL || import.meta.env.VITE_GANACHE_RPC_URL || defaultRpcUrl;

let provider;

export const getGanacheProvider = () => {
  if (!provider) {
    provider = new ethers.JsonRpcProvider(GANACHE_RPC_URL);
    provider.polling = true;
    provider.pollingInterval = 4000;
  }

  return provider;
};

export const resetGanacheProvider = () => {
  provider?.removeAllListeners?.();
  provider = null;
  return getGanacheProvider();
};

export const withRpcRetry = async (operation, { retries = 2 } = {}) => {
  let lastError;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await operation(getGanacheProvider());
    } catch (error) {
      lastError = error;
      const message = String(error?.message || "");
      const restartLike =
        message.includes("ECONNREFUSED") ||
        message.includes("network") ||
        message.includes("missing response") ||
        message.includes("filter not found");

      if (!restartLike || attempt >= retries) break;
      resetGanacheProvider();
      await new Promise((resolve) => window.setTimeout(resolve, 500 * (attempt + 1)));
    }
  }

  throw lastError;
};
