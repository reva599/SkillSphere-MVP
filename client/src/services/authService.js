import API from "./api";
import { getStoredSession } from "../utils/session";

export const getUser = () => {
  return getStoredSession().user;
};

export const register = async (data) => {
  const res = await API.post("/auth/register", data);
  return res.data;
};

export const login = async (data) => {
  const res = await API.post("/auth/login", data);
  return res.data;
};

export const getProfile = async () => {
  const res = await API.get("/auth/me");
  return res.data.user;
};

export const updateProfile = async (data) => {
  const res = await API.put("/auth/me", data);
  return res.data.user;
};

export const verifyWallet = async (data) => {
  const res = await API.post("/auth/wallet/verify", data);
  return res.data;
};
