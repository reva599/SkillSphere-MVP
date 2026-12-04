import axios from "axios";
import { clearAuthSession, getAuthToken, getStoredWallet, getStoredWalletChainId } from "../utils/session";

const API = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  withCredentials: true,
});

let navigateHandler = null;

export const setNavigate = (navigate) => {
  navigateHandler = navigate;
};

// Request interceptor: attach the connected wallet session.
API.interceptors.request.use((config) => {
  const token = getAuthToken();
  const walletAddress = getStoredWallet();
  const walletChainId = getStoredWalletChainId();

  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }

  if (walletAddress) {
    config.headers = config.headers || {};
    config.headers["X-Wallet-Address"] = walletAddress;
  }

  if (walletChainId) {
    config.headers = config.headers || {};
    config.headers["X-Wallet-Chain-Id"] = walletChainId;
  }

  // For FormData, let browser set Content-Type with boundary
  if (config.data instanceof FormData) {
    delete config.headers['Content-Type'];
  }

  return config;
});

// Response interceptor: Let components handle errors
API.interceptors.response.use(
  (response) => response,
  (error) => {
    const requestUrl = error?.config?.url || "";
    const isAdminRequest = requestUrl.startsWith("/admin");

    if (error?.response?.status === 401) {
      clearAuthSession();
      if (navigateHandler) {
        navigateHandler(isAdminRequest ? "/admin/login" : "/login", { replace: true });
      }
    }

    if (
      error?.response?.status === 403 &&
      isAdminRequest &&
      navigateHandler
    ) {
      navigateHandler("/admin/login", { replace: true });
    }

    return Promise.reject(error);
  }
);

export const handleApiError = (error, fallbackMessage = "Something went wrong") => {
  const message = error?.response?.data?.message;
  const code = error?.response?.data?.code || error?.code;

  const blockchainMessages = {
    INSUFFICIENT_FUNDS: "Admin wallet has insufficient ETH for gas fees.",
    NETWORK_ERROR: "Blockchain RPC is unavailable. Check the configured network.",
    TIMEOUT: "Blockchain transaction timed out. Check the network and try again.",
    CHAIN_ID_MISMATCH: "MetaMask and backend are configured for different blockchain networks.",
    CERTIFICATE_CONTRACT_NOT_DEPLOYED: "Certificate contract is not deployed on the configured network.",
    SIGNER_NOT_CONFIGURED: "Admin minting wallet is not configured with a funded account on the configured network.",
  };

  if (blockchainMessages[code]) {
    return blockchainMessages[code];
  }

  if (message === "Route not found") {
    return "Requested service is unavailable. Check that the backend is running on port 5000.";
  }

  if (
    error?.response?.status === 403 &&
    (
      message === "Insufficient permissions" ||
      message === "Not an admin" ||
      message === "Access denied" ||
      message === "Access Denied: Admin Only"
    )
  ) {
    return "You are not authorized to access admin panel";
  }

  return (
    message ||
    error?.response?.data?.error ||
    error?.message ||
    fallbackMessage
  );
};

// AUTH
export const register = (data) => API.post("/auth/register", data);

// PROJECTS
export const createProject = (data) => API.post("/projects", data);
export const getAllProjects = () => API.get("/projects");
export const getProjectById = (id) => API.get(`/projects/${id}`);
export const getUserProjects = () => API.get("/projects/user");

// DAO
export const getAllProposals = () => API.get("/dao");
export const createProposal = (data) => API.post("/dao", data);

// FUNDING
export const createFunding = (data) => API.post("/funding", data);
export const getAllFunding = () => API.get("/funding");

// CERTIFICATE
export const issueCertificate = (data) => API.post("/certificates", data);
export const verifyCertificate = (hash) =>
  API.get(`/certificates/verify/${hash}`);

// AI
export const generateIdea = (data) => API.post("/ai/generate-idea", data);

export default API;
