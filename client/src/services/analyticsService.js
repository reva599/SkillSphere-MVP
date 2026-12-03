import API from "./api";

export const getPlatformAnalytics = async () => {
  const res = await API.get("/analytics");
  return res.data.analytics;
};

export const getMyReputation = async () => {
  const res = await API.get("/analytics/me/reputation");
  return res.data;
};

export const getLeaderboard = async () => {
  const res = await API.get("/analytics/leaderboard");
  return res.data.users;
};
