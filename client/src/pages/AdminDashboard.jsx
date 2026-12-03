import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import {
  HiChartBar,
  HiCollection,
  HiCurrencyDollar,
  HiDocumentText,
  HiIdentification,
  HiSearch,
  HiUsers,
} from "react-icons/hi";
import {
  deleteAdminProject,
  deleteAdminUser,
  getAdminCertificates,
  getAdminDao,
  getAdminFunding,
  getAdminProjects,
  getAdminStats,
  getAdminUsers,
  approveAdminCertificate,
  rejectAdminCertificate,
  updateAdminDaoProposal,
  updateAdminFunding,
  updateAdminProjectStatus,
  updateAdminUser,
} from "../services/adminService";
import { handleApiError } from "../services/api";
import socket from "../services/socket";

const shortId = (id = "") => (id ? `${String(id).slice(0, 6)}...${String(id).slice(-4)}` : "");
const money = (value) => `${Number(value || 0).toFixed(2)} ETH`;

const statusClass = (status) => `admin-status ${String(status || "pending").toLowerCase()}`;

function AdminDashboard({ initialTab = "dashboard" }) {
  const [stats, setStats] = useState({});
  const [logs, setLogs] = useState([]);
  const [projects, setProjects] = useState([]);
  const [users, setUsers] = useState([]);
  const [dao, setDao] = useState([]);
  const [funding, setFunding] = useState([]);
  const [certificates, setCertificates] = useState([]);
  const [activeTab, setActiveTab] = useState(initialTab);
  const [query, setQuery] = useState("");
  const [certificateQuery, setCertificateQuery] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const loadAdminData = async () => {
    setLoading(true);
    try {
      const [statsData, projectRows, userRows, daoRows, fundingRows, certificateRows] = await Promise.all([
        getAdminStats(),
        getAdminProjects(),
        getAdminUsers(),
        getAdminDao(),
        getAdminFunding(),
        getAdminCertificates(),
      ]);

      setStats(statsData.stats || {});
      setLogs(statsData.logs || []);
      setProjects(projectRows || []);
      setUsers(userRows || []);
      setDao(daoRows || []);
      setFunding(fundingRows || []);
      setCertificates(certificateRows || []);
    } catch (error) {
      console.error("[ADMIN] Load failed:", error);
      toast.error(handleApiError(error, "You are not authorized to access admin panel"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();

    const handleAdminAction = (event) => setLogs((prev) => [event, ...prev].slice(0, 20));
    const handleProjectUpdated = (project) => setProjects((prev) => prev.map((item) => (item._id === project._id ? project : item)));
    const handleProjectDeleted = ({ projectId }) => setProjects((prev) => prev.filter((item) => item._id !== projectId));
    const handleUserUpdated = (user) => setUsers((prev) => prev.map((item) => (item._id === user._id ? user : item)));
    const handleUserDeleted = ({ userId }) => setUsers((prev) => prev.filter((item) => item._id !== userId));
    const handleDaoUpdated = (proposal) => setDao((prev) => prev.map((item) => (item._id === proposal._id ? proposal : item)));
    const handleFundingUpdated = (item) => setFunding((prev) => prev.map((row) => (row._id === item._id ? item : row)));
    const handleCertificateUpdated = (item) => setCertificates((prev) => {
      const exists = prev.some((row) => row._id === item._id);
      return exists ? prev.map((row) => (row._id === item._id ? item : row)) : [item, ...prev];
    });

    socket.on("adminAction", handleAdminAction);
    socket.on("projectUpdated", handleProjectUpdated);
    socket.on("projectDeleted", handleProjectDeleted);
    socket.on("userUpdated", handleUserUpdated);
    socket.on("userDeleted", handleUserDeleted);
    socket.on("daoUpdated", handleDaoUpdated);
    socket.on("fundingUpdated", handleFundingUpdated);
    socket.on("certificateUpdated", handleCertificateUpdated);

    return () => {
      socket.off("adminAction", handleAdminAction);
      socket.off("projectUpdated", handleProjectUpdated);
      socket.off("projectDeleted", handleProjectDeleted);
      socket.off("userUpdated", handleUserUpdated);
      socket.off("userDeleted", handleUserDeleted);
      socket.off("daoUpdated", handleDaoUpdated);
      socket.off("fundingUpdated", handleFundingUpdated);
      socket.off("certificateUpdated", handleCertificateUpdated);
    };
  }, []);

  const totals = useMemo(
    () => [
      { label: "Total Users", value: stats.totalUsers || 0, icon: HiUsers },
      { label: "Total Projects", value: stats.totalProjects || 0, icon: HiCollection },
      { label: "Total Campaigns", value: stats.totalCampaigns || 0, icon: HiCurrencyDollar },
      { label: "DAO Proposals", value: stats.totalDaoProposals || 0, icon: HiDocumentText },
      { label: "Certificates", value: stats.totalCertificates || 0, icon: HiIdentification },
      { label: "Funding Raised", value: money(stats.totalFundingRaised), icon: HiChartBar },
    ],
    [stats]
  );

  const filteredUsers = users.filter((user) => {
    const haystack = `${user.name || ""} ${user.email || ""} ${user.walletAddress || ""}`.toLowerCase();
    return haystack.includes(query.toLowerCase());
  });

  const filteredCertificates = certificates.filter((certificate) => {
    const haystack = [
      certificate.userName,
      certificate.recipientName,
      certificate.recipientEmail,
      certificate.projectTitle,
      certificate.skillName,
      certificate.project?.title,
      certificate.projectId?.title,
      certificate.walletAddress,
      certificate.status,
      certificate.certificateId,
    ].filter(Boolean).join(" ").toLowerCase();

    return haystack.includes(certificateQuery.toLowerCase());
  });

  const updateProject = async (id, status) => {
    try {
      const project = await updateAdminProjectStatus(id, status);
      setProjects((prev) => prev.map((item) => (item._id === id ? project : item)));
      toast.success(`Project ${status}`);
    } catch (error) {
      toast.error(handleApiError(error, "Project update failed"));
    }
  };

  const removeProject = async (id) => {
    try {
      await deleteAdminProject(id);
      setProjects((prev) => prev.filter((project) => project._id !== id));
      toast.success("Project deleted");
    } catch (error) {
      toast.error(handleApiError(error, "Delete failed"));
    }
  };

  const updateUser = async (id, payload) => {
    try {
      const user = await updateAdminUser(id, payload);
      setUsers((prev) => prev.map((item) => (item._id === id ? user : item)));
      toast.success("User updated");
    } catch (error) {
      toast.error(handleApiError(error, "User update failed"));
    }
  };

  const removeUser = async (id) => {
    try {
      await deleteAdminUser(id);
      setUsers((prev) => prev.filter((user) => user._id !== id));
      toast.success("User deleted");
    } catch (error) {
      toast.error(handleApiError(error, "User delete failed"));
    }
  };

  const updateDao = async (id, payload) => {
    try {
      const proposal = await updateAdminDaoProposal(id, payload);
      setDao((prev) => prev.map((item) => (item._id === id ? proposal : item)));
      toast.success("DAO proposal updated");
    } catch (error) {
      toast.error(handleApiError(error, "DAO update failed"));
    }
  };

  const updateCampaign = async (id, payload) => {
    try {
      const item = await updateAdminFunding(id, payload);
      setFunding((prev) => prev.map((row) => (row._id === id ? item : row)));
      toast.success("Campaign updated");
    } catch (error) {
      toast.error(handleApiError(error, "Campaign update failed"));
    }
  };

  const approveCertificate = async (id) => {
    try {
      const certificate = await approveAdminCertificate(id);
      setCertificates((prev) => prev.map((item) => (item._id === id ? certificate : item)));
      toast.success("Certificate approved and generated");
    } catch (error) {
      toast.error(handleApiError(error, "Certificate approval failed"), {
        autoClose: error?.response?.data?.code === "INSUFFICIENT_FUNDS" ? 8000 : 5000,
      });
    }
  };

  const rejectCertificate = async (id) => {
    const reason = window.prompt("Rejection reason", "Rejected by admin review");
    if (reason === null) return;

    try {
      const certificate = await rejectAdminCertificate(id, reason);
      setCertificates((prev) => prev.map((item) => (item._id === id ? certificate : item)));
      toast.success("Certificate request rejected");
    } catch (error) {
      toast.error(handleApiError(error, "Certificate rejection failed"));
    }
  };

  return (
    <section className="admin-dashboard">
      <div className="admin-topline">
        <div>
          <p className="eyebrow">Admin Dashboard</p>
          <h1>SkillSphere Control Center</h1>
          <p>Manage users, projects, crowdfunding, DAO activity, and NFT certificates.</p>
        </div>
        <button type="button" className="ghost-btn" onClick={loadAdminData}>Refresh</button>
      </div>

      <div className="admin-stats-grid">
        {totals.map((item) => {
          const Icon = item.icon;
          return (
            <article key={item.label} className="glass-card admin-stat-card">
              <div className="stat-icon"><Icon /></div>
              <p>{item.label}</p>
              <h3>{item.value}</h3>
            </article>
          );
        })}
      </div>

      <div className="glass-card admin-analytics">
        <div>
          <h3>Platform Analytics</h3>
          <p className="muted">Live operational mix across core SkillSphere entities.</p>
        </div>
        <div className="admin-chart">
          {totals.slice(0, 5).map((item) => {
            const width = Math.max(8, Math.min(100, Number(item.value || 0) * 12));
            return (
              <div key={item.label} className="chart-row">
                <span>{item.label}</span>
                <div><i style={{ width: `${width}%` }} /></div>
                <strong>{item.value}</strong>
              </div>
            );
          })}
        </div>
      </div>

      <div className="tab-row">
        {["dashboard", "projects", "users", "funding", "dao", "certificates", "logs"].map((tab) => (
          <button
            key={tab}
            type="button"
            className={activeTab === tab ? "tab-btn active" : "tab-btn"}
            onClick={() => setActiveTab(tab)}
          >
            {tab.toUpperCase()}
          </button>
        ))}
      </div>

      {loading && <p className="muted">Loading admin data...</p>}

      {activeTab === "dashboard" && (
        <div className="admin-summary-grid">
          <article className="glass-card section-card">
            <h3>Security Overview</h3>
            <p className="muted">Blocked users: {stats.blockedUsers || 0}</p>
            <p className="muted">Pending projects: {stats.pendingProjects || 0}</p>
            <p className="muted">Active campaigns: {stats.activeFunding || 0}</p>
          </article>
          <article className="glass-card section-card">
            <h3>Recent Admin Actions</h3>
            {logs.slice(0, 5).map((log, index) => (
              <p key={log._id || index} className="muted">{log.action} {log.targetType}</p>
            ))}
          </article>
        </div>
      )}

      {activeTab === "projects" && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Project</th><th>Owner</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {projects.map((project) => (
                <tr key={project._id}>
                  <td><strong>{project.title}</strong><span>{project.category || "uncategorized"}</span></td>
                  <td>{project.owner?.email || project.ownershipWallet || "unknown"}</td>
                  <td><span className={statusClass(project.status)}>{project.status || "pending"}</span></td>
                  <td className="table-actions">
                    <button onClick={() => updateProject(project._id, "approved")}>Approve</button>
                    <button onClick={() => updateProject(project._id, "rejected")}>Reject</button>
                    <button onClick={() => updateProject(project._id, "featured")}>Feature</button>
                    <button className="danger-btn" onClick={() => removeProject(project._id)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === "users" && (
        <>
          <div className="glass-card admin-search">
            <HiSearch />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search users by name, email, or wallet" />
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>User</th><th>Wallet</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {filteredUsers.map((user) => (
                  <tr key={user._id}>
                    <td><strong>{user.name || "Unnamed"}</strong><span>{user.email}</span></td>
                    <td>{user.walletAddress ? shortId(user.walletAddress) : "Not connected"}</td>
                    <td>{String(user.role || "USER").toUpperCase()}</td>
                    <td>{user.isBlocked ? "Blocked" : "Active"}</td>
                    <td className="table-actions">
                      <button onClick={() => updateUser(user._id, { role: "ADMIN" })}>Admin</button>
                      <button onClick={() => updateUser(user._id, { role: "USER" })}>User</button>
                      <button onClick={() => updateUser(user._id, { isBlocked: !user.isBlocked })}>{user.isBlocked ? "Unblock" : "Block"}</button>
                      <button className="danger-btn" onClick={() => removeUser(user._id)}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {activeTab === "funding" && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Campaign</th><th>Raised</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {funding.map((item) => (
                <tr key={item._id}>
                  <td><strong>{item.title || item.project?.title || "Funding Campaign"}</strong><span>{item.ownerWallet}</span></td>
                  <td>{money(item.raisedAmount)} / {money(item.goalAmount)}</td>
                  <td><span className={statusClass(item.status)}>{item.status}</span></td>
                  <td className="table-actions">
                    <button onClick={() => updateCampaign(item._id, { milestoneApproved: !item.milestoneApproved })}>
                      {item.milestoneApproved ? "Unapprove" : "Approve"} Milestone
                    </button>
                    <button onClick={() => updateCampaign(item._id, { status: "active", stoppedReason: "" })}>Activate</button>
                    <button className="danger-btn" onClick={() => updateCampaign(item._id, { status: "frozen" })}>Freeze</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === "dao" && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Proposal</th><th>Votes</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {dao.map((proposal) => (
                <tr key={proposal._id}>
                  <td><strong>{proposal.title}</strong><span>{proposal.proposalType}</span></td>
                  <td>For {proposal.votesFor || 0} / Against {proposal.votesAgainst || 0}</td>
                  <td><span className={statusClass(proposal.status)}>{proposal.status}</span></td>
                  <td className="table-actions">
                    <button onClick={() => updateDao(proposal._id, { status: "approved" })}>Approve</button>
                    <button onClick={() => updateDao(proposal._id, { status: "rejected" })}>Reject</button>
                    <button onClick={() => updateDao(proposal._id, { executed: !proposal.executed })}>{proposal.executed ? "Unexecute" : "Execute"}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === "certificates" && (
        <div className="admin-cert-grid">
          <div className="admin-cert-table-col">
            <div className="glass-card admin-search">
              <HiSearch />
              <input
                value={certificateQuery}
                onChange={(event) => setCertificateQuery(event.target.value)}
                placeholder="Search certificate requests by user, project, wallet, or status"
              />
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead><tr><th>Certificate</th><th>Recipient</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {filteredCertificates.map((certificate) => (
                    <tr key={certificate._id}>
                      <td>
                        <strong>{certificate.skillName || certificate.projectTitle || certificate.project?.title || certificate.projectId?.title || "Certificate"}</strong>
                        <span>{certificate.description || certificate.project?.description || certificate.projectId?.description || "No description"}</span>
                        <span>{certificate.certificateId || "Generated on approval"}</span>
                      </td>
                      <td>
                        <strong>{certificate.userName || certificate.recipientName || certificate.user?.name || certificate.userId?.name || "User"}</strong>
                        <span>{certificate.recipientEmail || certificate.user?.email || certificate.userId?.email || certificate.walletAddress}</span>
                        <span>{certificate.walletAddress || "No wallet"}</span>
                        <span>{certificate.requestedAt ? new Date(certificate.requestedAt).toLocaleString() : new Date(certificate.createdAt).toLocaleString()}</span>
                      </td>
                      <td><span className={statusClass(certificate.status)}>{certificate.status}</span></td>
                      <td className="table-actions">
                        {certificate.status === "pending" ? (
                          <>
                            <button onClick={() => approveCertificate(certificate._id)}>Approve</button>
                            <button className="danger-btn" onClick={() => rejectCertificate(certificate._id)}>Reject</button>
                          </>
                        ) : certificate.status === "approved" ? (
                          <span className="muted">{certificate.txHash ? `Tx ${shortId(certificate.txHash)}` : "Approved"}</span>
                        ) : (
                          <span className="muted">Rejected</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === "logs" && (
        <div className="activity-list">
          {logs.map((log, index) => (
            <div key={log._id || index} className="activity-item">
              <div>
                <h4>{log.action}</h4>
                <p>{log.targetType} {log.targetId ? shortId(log.targetId) : ""}</p>
              </div>
              <span className="muted">{new Date(log.createdAt).toLocaleString()}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default AdminDashboard;
