export const normalizeWallet = (wallet) => String(wallet || "").trim().toLowerCase();

export const ADMIN_WALLET = normalizeWallet(import.meta.env.VITE_ADMIN_WALLET);

export const isAdminWallet = (wallet) => (
  Boolean(ADMIN_WALLET) && normalizeWallet(wallet) === ADMIN_WALLET
);

export const applyWalletRole = (user, wallet) => {
  const normalizedWallet = normalizeWallet(wallet);

  return {
    ...(user || {}),
    walletAddress: normalizedWallet,
    role: isAdminWallet(normalizedWallet)
      ? "ADMIN"
      : String(user?.role || "USER").toUpperCase(),
  };
};
