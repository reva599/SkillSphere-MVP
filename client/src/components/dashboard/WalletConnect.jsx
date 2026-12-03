import { useWallet } from "../../contexts/WalletContext";

export default function WalletConnect() {
  const { account, connectWallet, isConnecting } = useWallet();

  return (
    <button
      type="button"
      onClick={connectWallet}
      disabled={isConnecting}
      className="bg-blue-600 text-white px-4 py-2 rounded"
    >
      {isConnecting
        ? "Connecting..."
        : account
        ? `${account.slice(0, 6)}...${account.slice(-4)}`
        : "Connect Wallet"}
    </button>
  );
}
