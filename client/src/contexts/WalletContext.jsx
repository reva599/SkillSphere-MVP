import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ethers } from "ethers";
import { toast } from "react-toastify";
import { useAuth } from "./AuthContext";
import { normalizeWallet } from "../utils/walletRole";
import { clearWalletSession, persistWalletSession } from "../utils/session";

export const WalletContext = createContext(null);

const WALLET_KEY = "wallet";
const WALLET_CONNECTED_KEY = "walletConnected";
const SUPPORTED_NETWORKS = {
  "0x539": {
    chainId: "0x539",
    chainName: "Ganache Local 1337",
    rpcUrls: [import.meta.env.VITE_GANACHE_RPC_URL || "http://127.0.0.1:7545"],
    nativeCurrency: { name: "Ethereum", symbol: "ETH", decimals: 18 },
    ...(import.meta.env.VITE_GANACHE_EXPLORER_URL
      ? { blockExplorerUrls: [import.meta.env.VITE_GANACHE_EXPLORER_URL] }
      : {}),
  },
  "0x7a69": {
    chainId: "0x7a69",
    chainName: "Hardhat Local 31337",
    rpcUrls: [import.meta.env.VITE_LOCALHOST_RPC_URL || "http://127.0.0.1:8545"],
    nativeCurrency: { name: "Ethereum", symbol: "ETH", decimals: 18 },
  },
  "0xaa36a7": {
    chainId: "0xaa36a7",
    chainName: "Sepolia",
    rpcUrls: [import.meta.env.VITE_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com"],
    blockExplorerUrls: ["https://sepolia.etherscan.io"],
    nativeCurrency: { name: "Sepolia Ether", symbol: "ETH", decimals: 18 },
  },
};

const configuredChainId = Number(
  import.meta.env.VITE_CHAIN_ID || import.meta.env.VITE_GANACHE_CHAIN_ID || 1337
);
const preferredChainId = `0x${configuredChainId.toString(16)}`;
const isConfiguredNetwork = (chainId) => chainId === preferredChainId;

const requestWithTimeout = (request, timeoutMs = 20000) =>
  Promise.race([
    request,
    new Promise((_, reject) => {
      window.setTimeout(() => reject(new Error("MetaMask request timed out. Check MetaMask and try again.")), timeoutMs);
    }),
  ]);

const getWalletErrorMessage = (error, fallback = "Wallet action failed") => {
  const code = error?.code || error?.info?.error?.code;
  const message = String(error?.shortMessage || error?.reason || error?.message || "");

  if (code === 4001 || message.toLowerCase().includes("user rejected")) {
    return "Wallet request rejected";
  }

  if (code === -32002 || message.toLowerCase().includes("already pending")) {
    return "MetaMask already has a pending request";
  }

  if (message.toLowerCase().includes("insufficient funds")) {
    return "Insufficient funds";
  }

  if (code === 4902 || message.toLowerCase().includes("chain")) {
    return "Wrong network";
  }

  return message || fallback;
};

export const WalletProvider = ({ children }) => {
  const { applyConnectedWallet, isAuthenticated, logout } = useAuth();
  const [account, setAccount] = useState(null);
  const [provider, setProvider] = useState(null);
  const [signer, setSigner] = useState(null);
  const [chainId, setChainId] = useState("");
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const connectPromiseRef = useRef(null);
  const lastToastRef = useRef("");

  const notifyOnce = useCallback((type, message) => {
    const key = `${type}:${message}`;
    if (lastToastRef.current === key) return;

    lastToastRef.current = key;
    toast[type](message);
    window.setTimeout(() => {
      if (lastToastRef.current === key) lastToastRef.current = "";
    }, 1200);
  }, []);

  const syncWalletRole = useCallback((walletAddress) => {
    const normalizedWallet = normalizeWallet(walletAddress);

    if (normalizedWallet) {
      applyConnectedWallet(normalizedWallet);
    }

    return normalizedWallet;
  }, [applyConnectedWallet]);

  const resetWallet = useCallback(() => {
    setAccount(null);
    setProvider(null);
    setSigner(null);
    setChainId("");
    setStatus("disconnected");
    setError("");
    clearWalletSession();
  }, []);

  const refreshProviderState = useCallback(async ({ requestAccounts = false } = {}) => {
    if (!window.ethereum) {
      resetWallet();
      setError("MetaMask is not installed.");
      return null;
    }

    const browserProvider = new ethers.BrowserProvider(window.ethereum);
    const nextChainId = await requestWithTimeout(window.ethereum.request({ method: "eth_chainId" }), 12000);
    const accounts = requestAccounts
      ? await requestWithTimeout(window.ethereum.request({ method: "eth_requestAccounts" }), 20000)
      : await requestWithTimeout(window.ethereum.request({ method: "eth_accounts" }), 12000);
    const nextAccount = normalizeWallet(accounts?.[0]) || null;

    setProvider(browserProvider);
    setChainId(nextChainId);

    if (!nextAccount) {
      resetWallet();
      return null;
    }

    const nextSigner = await browserProvider.getSigner();
    const nextStatus = isConfiguredNetwork(nextChainId) ? "connected" : "wrong-network";

    setAccount(nextAccount);
    setSigner(nextSigner);
    setStatus(nextStatus);
    setError("");
    persistWalletSession(nextAccount, nextChainId);
    syncWalletRole(nextAccount);

    if (nextStatus === "wrong-network") {
      notifyOnce("warning", "Wrong network");
    }

    return { provider: browserProvider, signer: nextSigner, account: nextAccount, chainId: nextChainId };
  }, [notifyOnce, resetWallet, syncWalletRole]);

  const ensureConfiguredNetwork = useCallback(async () => {
    if (!window.ethereum) {
      throw new Error("MetaMask is not installed.");
    }

    const currentChainId = await requestWithTimeout(window.ethereum.request({ method: "eth_chainId" }), 12000);
    if (isConfiguredNetwork(currentChainId)) {
      setChainId(currentChainId);
      return currentChainId;
    }

    const network = SUPPORTED_NETWORKS[preferredChainId];
    if (!network) {
      throw new Error(`Unsupported configured chain ID: ${configuredChainId}`);
    }

    setStatus("switching-network");

    try {
      await requestWithTimeout(window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: preferredChainId }],
      }), 20000);
    } catch (switchError) {
      if (switchError?.code !== 4902) throw switchError;

      await requestWithTimeout(window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [network],
      }), 20000);
    }

    const nextChainId = await requestWithTimeout(window.ethereum.request({ method: "eth_chainId" }), 12000).catch(() => preferredChainId);
    setChainId(nextChainId);
    return nextChainId;
  }, []);

  const connectWallet = useCallback(async () => {
    if (connectPromiseRef.current) return connectPromiseRef.current;

    connectPromiseRef.current = (async () => {
      try {
        if (!window.ethereum) {
          throw new Error("Install MetaMask to connect your wallet.");
        }

        setStatus("connecting");
        setError("");
        await ensureConfiguredNetwork();
        const state = await refreshProviderState({ requestAccounts: true });

        if (state?.account) {
          notifyOnce("success", "Wallet connected");
        }

        return state?.account || null;
      } catch (connectError) {
        const message = getWalletErrorMessage(connectError, "Wallet connection failed");
        console.error("Wallet connection failed:", connectError);
        setError(message);
        setStatus(message === "Wrong network" ? "wrong-network" : "error");
        notifyOnce(message === "Wrong network" ? "warning" : "error", message);
        return null;
      } finally {
        connectPromiseRef.current = null;
      }
    })();

    return connectPromiseRef.current;
  }, [ensureConfiguredNetwork, notifyOnce, refreshProviderState]);

  const getActiveSigner = useCallback(async () => {
    await ensureConfiguredNetwork();
    const state = await refreshProviderState({ requestAccounts: !account || !provider || !signer });

    if (!state?.signer) {
      throw new Error("Wallet disconnected. Reconnect MetaMask.");
    }

    return state.signer;
  }, [account, ensureConfiguredNetwork, provider, refreshProviderState, signer]);

  const disconnectWallet = useCallback(() => {
    resetWallet();
    logout();
    notifyOnce("info", "Wallet disconnected");
  }, [logout, notifyOnce, resetWallet]);

  useEffect(() => {
    const syncWalletFromMetaMask = async () => {
      if (!window.ethereum || !isAuthenticated) {
        resetWallet();
        return;
      }

      const previouslyConnected =
        sessionStorage.getItem(WALLET_CONNECTED_KEY) === "true" ||
        Boolean(sessionStorage.getItem(WALLET_KEY) || sessionStorage.getItem("walletAccount"));

      if (previouslyConnected) {
        await refreshProviderState({ requestAccounts: false });
      }
    };

    syncWalletFromMetaMask().catch((syncError) => {
      console.error("Wallet sync initialization failed:", syncError);
      resetWallet();
    });
  }, [isAuthenticated, refreshProviderState, resetWallet]);

  useEffect(() => {
    if (!window.ethereum) return undefined;

    const handleAccountsChanged = async (accounts) => {
      const nextAccount = normalizeWallet(accounts?.[0]) || null;

      if (nextAccount && isAuthenticated) {
        await refreshProviderState({ requestAccounts: false });
      } else {
        resetWallet();
        if (isAuthenticated) logout();
        notifyOnce("info", "Wallet disconnected");
      }
    };

    const handleChainChanged = async (nextChainId) => {
      setChainId(nextChainId);
      await refreshProviderState({ requestAccounts: false }).catch((chainError) => {
        console.error("Wallet chain refresh failed:", chainError);
      });
      if (!isConfiguredNetwork(nextChainId)) {
        setStatus("wrong-network");
        notifyOnce("warning", "Wrong network");
      }
    };

    const handleDisconnect = (disconnectError) => {
      console.warn("MetaMask disconnected:", disconnectError);
      resetWallet();
      if (isAuthenticated) logout();
      notifyOnce("info", "Wallet disconnected");
    };

    const handleConnect = ({ chainId: nextChainId } = {}) => {
      if (nextChainId) setChainId(nextChainId);
      if (!isAuthenticated) return;
      refreshProviderState({ requestAccounts: false }).catch(() => {});
    };

    window.ethereum.on("accountsChanged", handleAccountsChanged);
    window.ethereum.on("chainChanged", handleChainChanged);
    window.ethereum.on("disconnect", handleDisconnect);
    window.ethereum.on("connect", handleConnect);

    return () => {
      window.ethereum.removeListener("accountsChanged", handleAccountsChanged);
      window.ethereum.removeListener("chainChanged", handleChainChanged);
      window.ethereum.removeListener("disconnect", handleDisconnect);
      window.ethereum.removeListener("connect", handleConnect);
    };
  }, [isAuthenticated, logout, notifyOnce, refreshProviderState, resetWallet]);

  useEffect(() => {
    window.addEventListener("skillsphere:auth-cleared", resetWallet);
    return () => window.removeEventListener("skillsphere:auth-cleared", resetWallet);
  }, [resetWallet]);

  const value = useMemo(
    () => ({
      account,
      walletAddress: account,
      provider,
      signer,
      chainId,
      status,
      error,
      isConnecting: status === "connecting" || status === "switching-network",
      isConnected: Boolean(account && provider && signer && status === "connected"),
      connectWallet,
      disconnectWallet,
      ensureNetwork: ensureConfiguredNetwork,
      ensureGanacheNetwork: ensureConfiguredNetwork,
      getActiveSigner,
    }),
    [account, chainId, connectWallet, disconnectWallet, ensureConfiguredNetwork, error, getActiveSigner, provider, signer, status]
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
};

export const useWallet = () => {
  const context = useContext(WalletContext);
  if (!context) {
    throw new Error("useWallet must be used within WalletProvider");
  }
  return context;
};
