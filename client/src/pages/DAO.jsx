import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { createProposal, getProposals, voteProposal } from "../services/daoService";
import { handleApiError } from "../services/api";
import socket from "../services/socket";
import { useWallet } from "../contexts/WalletContext";

const getPercent = (value, total) => {
  if (!total) return 0;
  return Math.round((value / total) * 100);
};

function DAO() {
  const { isConnected, walletAddress } = useWallet();
  const [proposals, setProposals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [lastUpdate, setLastUpdate] = useState(null);
  const [form, setForm] = useState({
    title: "",
    description: "",
    proposalType: "governance",
    duration: 7,
  });

  const fetchDAOData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);

    try {
      const rows = await getProposals();
      setProposals(Array.isArray(rows) ? rows : []);
      setLastUpdate(new Date());
    } catch (error) {
      if (!silent) {
        toast.error(handleApiError(error, "Failed to fetch DAO proposals"));
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDAOData();

    const handleDaoUpdate = (data) => {
      if (data?.type === "NEW_PROPOSAL") {
        toast.info("New DAO proposal published");
      }

      if (data?.type === "NEW_VOTE") {
        toast.info("DAO vote count updated");
      }

      if (data?.type === "PROPOSAL_EXECUTED") {
        toast.info("DAO proposal executed");
      }

      fetchDAOData({ silent: true });
    };

    socket.on("dao:update", handleDaoUpdate);

    const pollingId = window.setInterval(() => {
      if (!socket.connected) {
        fetchDAOData({ silent: true });
      }
    }, 5000);

    return () => {
      socket.off("dao:update", handleDaoUpdate);
      window.clearInterval(pollingId);
    };
  }, [fetchDAOData]);

  const stats = useMemo(() => {
    const active = proposals.filter((proposal) => !proposal.executed && proposal.status !== "rejected").length;
    const totalVotes = proposals.reduce((sum, proposal) => sum + Number(proposal.votes || 0), 0);
    const approved = proposals.filter((proposal) => proposal.status === "approved").length;

    return [
      { label: "Active Proposals", value: active },
      { label: "Total Votes", value: totalVotes },
      { label: "Approved", value: approved },
    ];
  }, [proposals]);

  const submitProposal = async (event) => {
    event.preventDefault();
    setSaving(true);

    try {
      await createProposal({
        ...form,
        duration: Number(form.duration),
      });
      setForm({ title: "", description: "", proposalType: "governance", duration: 7 });
      toast.success("Proposal created");
      fetchDAOData({ silent: true });
    } catch (error) {
      toast.error(handleApiError(error, "Proposal creation failed"));
    } finally {
      setSaving(false);
    }
  };

  const castVote = async (proposalId, vote) => {
    if (!isConnected) {
      toast.error("Connect MetaMask before voting.");
      return;
    }

    try {
      await voteProposal(proposalId, { vote });
      toast.success(`Vote ${vote === "yes" ? "for" : "against"} recorded`);
      fetchDAOData({ silent: true });
    } catch (error) {
      toast.error(handleApiError(error, "Vote failed"));
    }
  };

  return (
    <section className="page-shell">
      <div className="page-head">
        <h1>DAO Governance</h1>
        <p>Live proposals, votes, and DAO counts update automatically across connected users.</p>
        {walletAddress && <p className="muted">Connected wallet: {walletAddress.slice(0, 6)}...{walletAddress.slice(-4)}</p>}
      </div>

      <div className="stats-grid three">
        {stats.map((item) => (
          <article key={item.label} className="glass-card stat-card">
            <h3>{item.value}</h3>
            <p>{item.label}</p>
          </article>
        ))}
      </div>

      <article className="glass-card section-card">
        <form onSubmit={submitProposal} className="form-grid">
          <label>
            Title
            <input
              value={form.title}
              onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
              placeholder="Protocol upgrade proposal"
            />
          </label>

          <label>
            Type
            <select
              value={form.proposalType}
              onChange={(event) => setForm((prev) => ({ ...prev, proposalType: event.target.value }))}
            >
              <option value="governance">Governance</option>
              <option value="funding">Funding</option>
              <option value="technical">Technical</option>
              <option value="other">Other</option>
            </select>
          </label>

          <label>
            Duration Days
            <input
              type="number"
              min="1"
              max="30"
              value={form.duration}
              onChange={(event) => setForm((prev) => ({ ...prev, duration: event.target.value }))}
            />
          </label>

          <label className="full-width">
            Description
            <textarea
              rows={4}
              value={form.description}
              onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
              placeholder="Explain the change, impact, and success criteria..."
            />
          </label>

          <div className="form-actions full-width">
            <button type="submit" className="gradient-btn" disabled={saving}>
              {saving ? "Creating..." : "Create Proposal"}
            </button>
            <span className="muted">
              {socket.connected ? "Live updates connected" : "Socket offline, polling every 5 seconds"}
              {lastUpdate ? ` | Updated ${lastUpdate.toLocaleTimeString()}` : ""}
            </span>
          </div>
        </form>
      </article>

      {loading && <p className="muted">Loading DAO proposals...</p>}

      <div className="proposal-list">
        {proposals.map((proposal) => {
          const total = Number(proposal.votes || 0);
          const forVotes = Number(proposal.votesFor || 0);
          const againstVotes = Number(proposal.votesAgainst || 0);
          const forPercent = getPercent(forVotes, total);
          const againstPercent = getPercent(againstVotes, total);

          return (
            <article key={proposal._id} className="glass-card proposal-card">
              <div className="project-card-head">
                <h3>{proposal.title}</h3>
                <span className="status-badge">{proposal.status || "pending"}</span>
              </div>
              <p>{proposal.description}</p>
              <p className="muted">
                Type: {proposal.proposalType || "governance"} | Votes: {total} | Executed: {String(proposal.executed)}
              </p>
              <div className="vote-progress">
                <div>
                  <span>For ({forVotes}, {forPercent}%)</span>
                  <div className="progress-track">
                    <div className="progress-fill for" style={{ width: `${forPercent}%` }} />
                  </div>
                </div>
                <div>
                  <span>Against ({againstVotes}, {againstPercent}%)</span>
                  <div className="progress-track">
                    <div className="progress-fill against" style={{ width: `${againstPercent}%` }} />
                  </div>
                </div>
              </div>
              <div className="form-actions">
                <button type="button" className="success-btn" onClick={() => castVote(proposal._id, "yes")} disabled={!isConnected}>
                  Vote For
                </button>
                <button type="button" className="danger-btn" onClick={() => castVote(proposal._id, "no")} disabled={!isConnected}>
                  Vote Against
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export default DAO;
