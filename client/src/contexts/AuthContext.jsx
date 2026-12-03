import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  login as loginService,
  register as registerService,
  getProfile as getProfileService,
  updateProfile as updateProfileService,
  verifyWallet as verifyWalletService,
} from "../services/authService";
import { adminLogin as adminLoginService } from "../services/adminService";
import { applyWalletRole } from "../utils/walletRole";
import {
  clearAuthSession,
  decodeJwtPayload,
  getStoredSession,
  isTokenExpired,
  persistAuthSession,
} from "../utils/session";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const queryClient = useQueryClient();
  const [session, setSession] = useState(() => getStoredSession());
  const [user, setUser] = useState(() => session.user);
  const [token, setToken] = useState(() => session.token);
  const [loading, setLoading] = useState(false);

  const persistSession = useCallback(({ token, user, rememberMe = session.rememberMe } = {}) => {
    persistAuthSession({ token, user, rememberMe });
    setSession({ token: token || null, user: user || null, rememberMe: Boolean(rememberMe && token) });
  }, [session.rememberMe]);

  const logout = useCallback(() => {
    clearAuthSession();
    queryClient.clear();
    setSession({ token: null, user: null, rememberMe: false });
    setUser(null);
    setToken(null);
  }, [queryClient]);

  const login = async (payload) => {
    setLoading(true);
    try {
      const { rememberMe = false, ...credentials } = payload || {};
      const data = await loginService(credentials);
      persistSession({ token: data.token, user: data.user, rememberMe });
      setToken(data.token);
      setUser(data.user);
      return data;
    } finally {
      setLoading(false);
    }
  };

  const adminLogin = async (payload) => {
    setLoading(true);
    try {
      const { rememberMe = false, ...credentials } = payload || {};
      const data = await adminLoginService(credentials);
      persistSession({ token: data.token, user: data.user, rememberMe });
      setToken(data.token);
      setUser(data.user);
      return data;
    } finally {
      setLoading(false);
    }
  };

  const register = async (payload) => {
    setLoading(true);
    try {
      const data = await registerService(payload);
      return data;
    } finally {
      setLoading(false);
    }
  };

  const refreshProfile = async () => {
    const profile = await getProfileService();
    persistSession({ token, user: profile });
    setUser(profile);
    return profile;
  };

  const updateProfile = async (payload) => {
    const profile = await updateProfileService(payload);
    persistSession({ token, user: profile });
    setUser(profile);
    return profile;
  };

  const verifyWallet = async (payload) => {
    const data = await verifyWalletService(payload);
    persistSession({ token: data.token, user: data.user });
    setToken(data.token);
    setUser(data.user);
    return data;
  };

  const applyConnectedWallet = useCallback((walletAddress) => {
    if (!token || !user) return;

    setUser((currentUser) => {
      const nextUser = applyWalletRole(currentUser, walletAddress);
      if (token) persistSession({ token, user: nextUser });
      console.log("[AUTH] Wallet role applied:", {
        walletAddress: nextUser.walletAddress,
        role: nextUser.role,
      });
      return nextUser;
    });
  }, [persistSession, token, user]);

  useEffect(() => {
    if (!token || isTokenExpired(token)) {
      if (token) logout();
      return undefined;
    }

    const payload = decodeJwtPayload(token);
    if (!payload.exp) return undefined;

    const timeoutId = window.setTimeout(logout, Math.max(payload.exp * 1000 - Date.now(), 0));
    return () => window.clearTimeout(timeoutId);
  }, [logout, token]);

  useEffect(() => {
    const handleAuthCleared = () => {
      queryClient.clear();
      setSession({ token: null, user: null, rememberMe: false });
      setUser(null);
      setToken(null);
    };

    window.addEventListener("skillsphere:auth-cleared", handleAuthCleared);
    return () => window.removeEventListener("skillsphere:auth-cleared", handleAuthCleared);
  }, [queryClient]);

  const value = {
    user,
    token,
    isAuthenticated: Boolean(token) && !isTokenExpired(token),
    loading,
    login,
    adminLogin,
    register,
    refreshProfile,
    updateProfile,
    verifyWallet,
    applyConnectedWallet,
    logout,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
