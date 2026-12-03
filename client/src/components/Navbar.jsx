import { NavLink, useNavigate } from "react-router-dom";
import { FaWallet } from "react-icons/fa";
import { useWallet } from "../contexts/WalletContext";

const formatWallet = (address) => {
  if (!address) return "Connect Wallet";
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
};

function Navbar() {
  const { account, connectWallet, disconnectWallet, isConnecting, status } = useWallet();
  const navigate = useNavigate();

  const handleWalletClick = async () => {
    if (account) {
      disconnectWallet();
      navigate("/", { replace: true });
      return;
    }

    await connectWallet();
  };

  return (
    <nav className="navbar">
      <div className="nav-left">
        <h2 className="logo">SkillSphere</h2>
      </div>

      <div className="nav-links">
        <NavLink to="/dashboard">Dashboard</NavLink>
        <NavLink to="/upload">Upload</NavLink>
        <NavLink to="/projects">Projects</NavLink>
        <NavLink to="/dao">DAO</NavLink>
        <NavLink to="/profile">Profile</NavLink>
        <NavLink to="/crowdfunding">Funding</NavLink>
        <NavLink to="/certificates">Certificates</NavLink>
      </div>

      <div className="nav-right">
        <button className="wallet-btn" type="button" onClick={handleWalletClick} disabled={isConnecting}>
          <FaWallet />
          {isConnecting ? "Connecting..." : status === "wrong-network" ? "Wrong Network" : account ? `Disconnect ${formatWallet(account)}` : "Connect Wallet"}
        </button>
      </div>
    </nav>
  );
}

export default Navbar;
