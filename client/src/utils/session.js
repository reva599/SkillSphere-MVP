const AUTH_TOKEN_KEY = "token";
const AUTH_USER_KEY = "user";
const REMEMBER_KEY = "rememberMe";
const WALLET_KEYS = ["wallet", "walletConnected", "walletAccount", "walletAddress", "walletChainId"];

const parseJson = (value) => {
  try {
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
};

export const decodeJwtPayload = (token) => {
  const payload = token?.split(".")?.[1];
  if (!payload) return null;

  try {
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
};

export const isTokenExpired = (token) => {
  if (!token || token.split(".").length !== 3) return true;

  const payload = decodeJwtPayload(token);
  if (!payload) return true;
  if (!payload.exp) return false;
  return payload.exp * 1000 <= Date.now();
};

export const clearWalletSession = () => {
  WALLET_KEYS.forEach((key) => {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  });
};

export const clearAuthSession = () => {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
  localStorage.removeItem(REMEMBER_KEY);
  sessionStorage.clear();
  clearWalletSession();

  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("skillsphere:auth-cleared"));
  }
};

export const getStoredSession = () => {
  const sessionToken = sessionStorage.getItem(AUTH_TOKEN_KEY);
  const sessionUser = parseJson(sessionStorage.getItem(AUTH_USER_KEY));

  if (sessionToken) {
    if (isTokenExpired(sessionToken)) {
      clearAuthSession();
      return { token: null, user: null, rememberMe: false };
    }

    return { token: sessionToken, user: sessionUser, rememberMe: false };
  }

  const rememberMe = localStorage.getItem(REMEMBER_KEY) === "true";
  const localToken = localStorage.getItem(AUTH_TOKEN_KEY);
  const localUser = parseJson(localStorage.getItem(AUTH_USER_KEY));

  if (!rememberMe && localToken) {
    clearAuthSession();
    return { token: null, user: null, rememberMe: false };
  }

  if (rememberMe && localToken) {
    if (isTokenExpired(localToken)) {
      clearAuthSession();
      return { token: null, user: null, rememberMe: false };
    }

    return { token: localToken, user: localUser, rememberMe: true };
  }

  return { token: null, user: null, rememberMe: false };
};

export const persistAuthSession = ({ token, user, rememberMe = false } = {}) => {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
  localStorage.removeItem(REMEMBER_KEY);
  sessionStorage.removeItem(AUTH_TOKEN_KEY);
  sessionStorage.removeItem(AUTH_USER_KEY);

  if (!token || !user) return;

  const storage = rememberMe ? localStorage : sessionStorage;
  storage.setItem(AUTH_TOKEN_KEY, token);
  storage.setItem(AUTH_USER_KEY, JSON.stringify(user));

  if (rememberMe) {
    localStorage.setItem(REMEMBER_KEY, "true");
  }
};

export const getAuthToken = () => {
  const { token } = getStoredSession();
  return token;
};

export const getStoredWallet = () =>
  localStorage.getItem("wallet") || sessionStorage.getItem("wallet");

export const getStoredWalletChainId = () =>
  localStorage.getItem("walletChainId") || sessionStorage.getItem("walletChainId");

export const persistWalletSession = (walletAddress, chainId = "") => {
  if (!walletAddress) {
    clearWalletSession();
    return;
  }

  sessionStorage.setItem("wallet", walletAddress);
  sessionStorage.setItem("walletConnected", "true");
  if (chainId) sessionStorage.setItem("walletChainId", chainId);
  localStorage.removeItem("wallet");
  localStorage.removeItem("walletConnected");
  localStorage.removeItem("walletAccount");
  localStorage.removeItem("walletChainId");
};
