import { HiArrowUp, HiChartBar, HiCollection, HiPhotograph, HiScale } from "react-icons/hi";
import { Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { getLeaderboard, getMyReputation, getPlatformAnalytics } from "../services/analyticsService";
import { getProjectActivity } from "../services/projectService";
import { handleApiError } from "../services/api";

const formatEth = (value) => `${Number(value || 0).toFixed(3)} ETH`;
const shortWallet = (wallet) => wallet ? `${wallet.slice(0, 6)}...${wallet.slice(-4)}` : "No wallet";
const timeAgo = (value) => {
  if (!value) return "recently";
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.max(1, Math.round(diff / 60000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
};

function Dashboard() {
  const [analytics, setAnalytics] = useState(null);
  const [reputation, setReputation] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const loadDashboard = async () => {
      setLoading(true);
      try {
        const [analyticsData, reputationData, leaderboardRows, activityRows] = await Promise.all([
          getPlatformAnalytics(),
          getMyReputation(),
          getLeaderboard(),
          getProjectActivity().catch(() => []),
        ]);

        if (!active) return;
        setAnalytics(analyticsData);
        setReputation(reputationData.reputation);
        setLeaderboard(Array.isArray(leaderboardRows) ? leaderboardRows : []);
        setActivities(Array.isArray(activityRows) ? activityRows : []);
      } catch (error) {
        if (active) toast.error(handleApiError(error, "Failed to load ecosystem analytics"));
      } finally {
        if (active) setLoading(false);
      }
    };

    loadDashboard();
    return () => {
      active = false;
    };
  }, []);

  const stats = useMemo(() => [
    { title: "Total Projects", value: analytics?.totalProjects ?? 0, change: `${analytics?.walletAdoptionRate ?? 0}% wallets`, icon: HiCollection },
    { title: "NFTs Minted", value: analytics?.nftCertificates ?? 0, change: `${analytics?.totalCertificates ?? 0} certs`, icon: HiPhotograph },
    { title: "DAO Participation", value: analytics?.totalProposals ?? 0, change: `${analytics?.activeProposals ?? 0} active`, icon: HiScale },
    { title: "Funds Raised", value: formatEth(analytics?.totalFundsRaised), change: `${analytics?.totalContributions ?? 0} tx`, icon: HiChartBar },
  ], [analytics]);

  return (
    <section className="page-shell">
      <div className="page-head">
        <h1>Innovation Ecosystem Dashboard</h1>
        <p>Track your projects, governance impact, certificates, and crowdfunding momentum.</p>
      </div>

      <div className="stats-grid">
        {stats.map((item) => {
          const Icon = item.icon;
          return (
            <article key={item.title} className="glass-card stat-card">
              <div className="stat-head">
                <span className="stat-icon"><Icon /></span>
                <span className="growth-pill"><HiArrowUp /> {item.change}</span>
              </div>
              <h3>{item.value}</h3>
              <p>{item.title}</p>
            </article>
          );
        })}
      </div>

      <div className="page-grid two-col">
        <article className="glass-card section-card">
          <h2>Recent Activity</h2>
          <div className="activity-list">
            {loading && <p className="muted">Loading live ecosystem activity...</p>}
            {!loading && activities.length === 0 && <p className="muted">Upload a project to start your activity feed.</p>}
            {activities.map((item) => (
              <div key={item.id || item.title} className="activity-item">
                <div>
                  <h4>{item.title}</h4>
                  <p>{item.desc || `${item.views || 0} views and ${item.likes || 0} likes`}</p>
                </div>
                <span>{item.time || timeAgo(item.updatedAt)}</span>
              </div>
            ))}
          </div>
        </article>

        <article className="glass-card section-card">
          <h2>Reputation</h2>
          <div className="reputation-panel">
            <div>
              <span className="tiny-label">Innovation Score</span>
              <strong>{reputation?.innovationScore ?? 0}</strong>
            </div>
            <div>
              <span className="tiny-label">DAO Score</span>
              <strong>{reputation?.daoParticipationScore ?? 0}</strong>
            </div>
            <div>
              <span className="tiny-label">Contribution Score</span>
              <strong>{reputation?.contributionScore ?? 0}</strong>
            </div>
            <div>
              <span className="tiny-label">Total</span>
              <strong>{reputation?.totalScore ?? 0}</strong>
            </div>
          </div>
          <div className="tag-row">
            {(reputation?.badges || []).map((badge) => (
              <span key={badge.code} className="tag">{badge.label}</span>
            ))}
          </div>
          <h2>Quick Actions</h2>
          <div className="quick-actions-col">
            <Link to="/upload" className="gradient-btn">Upload Project</Link>
            <Link to="/dao" className="ghost-btn">View Proposals</Link>
            <Link to="/projects" className="ghost-btn">Browse Projects</Link>
          </div>
        </article>
      </div>

      <article className="glass-card section-card">
        <h2>Top Innovators</h2>
        <div className="leaderboard-grid">
          {leaderboard.map((user, index) => (
            <div key={user._id || user.walletAddress || user.name} className="leaderboard-row">
              <span>#{index + 1}</span>
              <strong>{user.name || shortWallet(user.walletAddress)}</strong>
              <small>{shortWallet(user.walletAddress)}</small>
              <b>{user.reputation?.totalScore || 0}</b>
            </div>
          ))}
          {!loading && leaderboard.length === 0 && <p className="muted">Reputation rankings appear as users build, vote, fund, and earn NFT certificates.</p>}
        </div>
      </article>
    </section>
  );
}

export default Dashboard;
