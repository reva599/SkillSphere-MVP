const DEFAULT_ADMIN_WALLET = "";
const ADMIN_WALLET = String(process.env.ADMIN_WALLET || DEFAULT_ADMIN_WALLET).toLowerCase();
const ADMIN_WALLET_ALLOWLIST = String(process.env.ADMIN_WALLET_ALLOWLIST || ADMIN_WALLET)
  .split(",")
  .map((wallet) => wallet.trim().toLowerCase())
  .filter(Boolean);

const normalizeWallet = (wallet) => String(wallet || "").trim().toLowerCase();

const isAdminWallet = (wallet) => ADMIN_WALLET_ALLOWLIST.includes(normalizeWallet(wallet));

const PLATFORM_ROLES = ["USER", "ADMIN", "REVIEWER", "INVESTOR", "MENTOR", "DAO_MEMBER"];

const getRoleForWallet = (wallet) => (isAdminWallet(wallet) ? "ADMIN" : "USER");

const getEffectiveRole = (user) => {
  const storedRole = String(user?.role || "").toUpperCase();
  if (storedRole === "ADMIN" || getRoleForWallet(user?.walletAddress) === "ADMIN") {
    return "ADMIN";
  }

  return PLATFORM_ROLES.includes(storedRole) ? storedRole : "USER";
};

module.exports = {
  ADMIN_WALLET,
  ADMIN_WALLET_ALLOWLIST,
  PLATFORM_ROLES,
  normalizeWallet,
  isAdminWallet,
  getRoleForWallet,
  getEffectiveRole,
};
