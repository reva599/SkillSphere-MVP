import { FaCoins, FaWallet } from "react-icons/fa";

function TokenSection() {
  return (
    <div className="token-section">
      <div className="token-card">
        <div className="token-header">
          <FaCoins className="token-icon" />
          <h2>SKILL Token Balance</h2>
        </div>

        <div className="token-balance">
          <h1>1,250</h1>
          <span>SKILL</span>
        </div>

        <div className="token-actions">
          <button className="primary-btn">
            <FaWallet /> Connect Wallet
          </button>
          <button className="secondary-btn">
            Transfer
          </button>
        </div>
      </div>
    </div>
  );
}

export default TokenSection;
