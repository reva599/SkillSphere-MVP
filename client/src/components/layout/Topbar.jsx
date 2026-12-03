import { HiBell, HiMenuAlt2, HiSearch } from "react-icons/hi";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { useWallet } from "../../contexts/WalletContext";

const formatWallet = (address) => {
  if (!address) return "Not connected";
  if (address.length < 12) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
};

function Topbar({ onToggleSidebar }) {
  const { logout } = useAuth();
  const { account, connectWallet, disconnectWallet, status, isConnecting } = useWallet();
  const navigate = useNavigate();

  const handleDisconnect = () => {
    disconnectWallet();
    navigate("/", { replace: true });
  };

  const handleLogout = () => {
    disconnectWallet();
    logout();
    navigate("/", { replace: true });
  };

  return (
    <header className="topbar glass-card">
      <button
        type="button"
        className="icon-btn mobile-only"
        aria-label="Toggle sidebar"
        onClick={onToggleSidebar}
      >
        <HiMenuAlt2 />
      </button>

      <div className="search-shell">
        <HiSearch />
        <input type="search" placeholder="Search projects, campaigns, NFTs..." />
      </div>

      <div className="topbar-actions">
        <button type="button" className="icon-btn" aria-label="Notifications">
          <HiBell />
        </button>
        {account ? (
          <div className="wallet-control-group">
            <span className={status === "wrong-network" ? "wallet-badge warning" : "wallet-badge"}>
              {status === "wrong-network" ? "Wrong network" : formatWallet(account)}
            </span>
            <button type="button" className="wallet-disconnect-btn" onClick={handleDisconnect}>
              Disconnect
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="gradient-btn"
            onClick={connectWallet}
            disabled={isConnecting}
          >
            {isConnecting ? "Connecting..." : "Connect Wallet"}
          </button>
        )}
        <button type="button" className="wallet-logout-btn" onClick={handleLogout}>
          Logout
        </button>
      </div>
    </header>
  );
}

export default Topbar;
