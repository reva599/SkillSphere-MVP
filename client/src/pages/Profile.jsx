import { HiGlobeAlt, HiLink, HiMail } from "react-icons/hi";
import { toast } from "react-toastify";
import { useAuth } from "../contexts/AuthContext";
import { useWallet } from "../contexts/WalletContext";

function Profile() {
  const { user, verifyWallet } = useAuth();
  const { connectWallet, getActiveSigner, walletAddress, chainId, isConnecting } = useWallet();
  const reputation = user?.reputation || {};
  const profileStats = [
    { label: "Innovation", value: reputation.innovationScore || 0 },
    { label: "DAO", value: reputation.daoParticipationScore || 0 },
    { label: "Contribution", value: reputation.contributionScore || 0 },
    { label: "Total", value: reputation.totalScore || 0 },
  ];

  const handleVerifyWallet = async () => {
    try {
      const connectedWallet = walletAddress || await connectWallet();
      if (!connectedWallet) {
        toast.error("Connect MetaMask before verification.");
        return;
      }

      const signer = await getActiveSigner();
      const message = `SkillSphere wallet verification\nWallet: ${connectedWallet}\nTime: ${new Date().toISOString()}`;
      const signature = await signer.signMessage(message);
      await verifyWallet({ walletAddress: connectedWallet, chainId, message, signature });
      toast.success("Wallet verified and linked to your identity");
    } catch (error) {
      const message = error?.response?.data?.message || error?.message || "Wallet verification failed";
      toast.error(message);
    }
  };

  return (
    <section className="page-shell">
      <div className="profile-hero glass-card">
        <div className="profile-banner" />
        <div className="avatar-wrap">
          <div className="avatar-circle">{(user?.name || "S").slice(0, 1)}</div>
          <h2>{user?.name || "SkillSphere User"}</h2>
          <p>{user?.role || "Innovator"}</p>
        </div>
        <div className="profile-stats">
          {profileStats.map((item) => (
            <div key={item.label}>
              <h4>{item.value}</h4>
              <p>{item.label}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="page-grid two-col">
        <article className="glass-card section-card">
          <h3>About</h3>
          <p>
            Building Web3-native products across AI, blockchain identity, and decentralized governance.
            Focused on meaningful innovation with measurable social impact.
          </p>
          <div className="social-row">
            <span><HiMail /> {user?.email || "hello@skillsphere.dev"}</span>
            <span><HiLink /> github.com/skillsphere</span>
            <span><HiGlobeAlt /> skillsphere.app</span>
          </div>
        </article>

        <article className="glass-card section-card">
          <h3>Wallet</h3>
          <p className="wallet-line">{walletAddress || user?.walletAddress || "No verified wallet yet"}</p>
          <button type="button" className="gradient-btn" onClick={handleVerifyWallet} disabled={isConnecting}>
            {isConnecting ? "Connecting..." : "Verify Wallet"}
          </button>
        </article>
      </div>
    </section>
  );
}

export default Profile;
