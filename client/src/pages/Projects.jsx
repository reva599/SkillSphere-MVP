import { useEffect, useMemo, useState } from "react";
import { HiFilter, HiHeart, HiEye } from "react-icons/hi";
import { toast } from "react-toastify";
import {
  fundProject,
  getAllProjects,
  likeProject,
  markCertificateMinted,
  voteProject,
} from "../services/projectService";
import socket from "../services/socket";

const categories = ["All", "AI", "Blockchain", "IoT", "Healthcare", "Energy"];

const formatCategory = (category = "") => {
  const categoryMap = {
    "ai-ml": "AI",
    blockchain: "Blockchain",
    iot: "IoT",
    healthcare: "Healthcare",
    energy: "Energy",
  };

  return categoryMap[category] || category;
};

const getOwnerLabel = (owner, wallet) => {
  if (owner?.name) return owner.name;
  if (wallet) return `${wallet.slice(0, 6)}...${wallet.slice(-4)}`;
  return "Unknown";
};

function Projects() {
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);

  const patchProject = (projectId, patch) => {
    setProjects((prev) =>
      prev.map((project) =>
        project._id === String(projectId) ? { ...project, ...patch } : project
      )
    );
  };

  useEffect(() => {
    let mounted = true;

    const loadProjects = async () => {
      try {
        const initialProjects = await getAllProjects();
        if (mounted) setProjects(initialProjects);
      } catch (error) {
        console.error("[PROJECTS] Failed to load projects:", error);
        toast.error("Failed to load projects");
      } finally {
        if (mounted) setLoading(false);
      }
    };

    loadProjects();

    const handleProjectAdded = (newProject) => {
      setProjects((prev) => {
        if (prev.some((project) => project._id === newProject._id)) return prev;
        return [newProject, ...prev];
      });
      toast.success(`New project published: ${newProject.title}`);
    };
    const handleLikeUpdated = ({ projectId, likes }) => {
      patchProject(projectId, { likes: Array.from({ length: likes }) });
    };
    const handleVoteUpdated = ({ projectId, votes }) => {
      patchProject(projectId, { votes });
    };
    const handleFundUpdated = ({ projectId, totalAmount }) => {
      patchProject(projectId, { funds: totalAmount });
    };
    const handleCertificateMinted = ({ projectId, txHash, owner, status }) => {
      patchProject(projectId, { txHash, ownershipWallet: owner, status });
      toast.success("Certificate minted");
    };

    socket.on("projectAdded", handleProjectAdded);
    socket.on("likeUpdated", handleLikeUpdated);
    socket.on("voteUpdated", handleVoteUpdated);
    socket.on("fundUpdated", handleFundUpdated);
    socket.on("certificateMinted", handleCertificateMinted);

    return () => {
      mounted = false;
      socket.off("projectAdded", handleProjectAdded);
      socket.off("likeUpdated", handleLikeUpdated);
      socket.off("voteUpdated", handleVoteUpdated);
      socket.off("fundUpdated", handleFundUpdated);
      socket.off("certificateMinted", handleCertificateMinted);
    };
  }, []);

  const handleLike = async (projectId) => {
    const currentProject = projects.find((project) => project._id === projectId);
    patchProject(projectId, {
      likes: Array.from({ length: (currentProject?.likes?.length || 0) + 1 }),
    });

    try {
      await likeProject(projectId);
    } catch (error) {
      console.error("[PROJECTS] Like failed:", error);
      toast.error(error.response?.data?.message || "Like failed");
      patchProject(projectId, { likes: currentProject?.likes || [] });
    }
  };

  const handleVote = async (projectId, vote) => {
    try {
      const result = await voteProject(projectId, vote);
      patchProject(projectId, { votes: result.votes });
      toast.success("Vote recorded");
    } catch (error) {
      console.error("[PROJECTS] Vote failed:", error);
      toast.error(error.response?.data?.message || "Vote failed");
    }
  };

  const handleFund = async (projectId) => {
    const amount = Number(window.prompt("Funding amount", "1"));
    if (!Number.isFinite(amount) || amount <= 0) return;

    try {
      const result = await fundProject(projectId, amount);
      patchProject(projectId, { funds: result.totalAmount });
      toast.success("Funding recorded");
    } catch (error) {
      console.error("[PROJECTS] Funding failed:", error);
      toast.error(error.response?.data?.message || "Funding failed");
    }
  };

  const handleMint = async (projectId) => {
    const owner = window.prompt("Owner wallet address");
    const txHash = window.prompt("Certificate/NFT transaction hash");
    if (!owner || !txHash) return;

    try {
      const result = await markCertificateMinted(projectId, { owner, txHash });
      patchProject(projectId, {
        txHash: result.txHash,
        ownershipWallet: result.owner,
        status: result.status,
      });
      toast.success("Mint status updated");
    } catch (error) {
      console.error("[PROJECTS] Mint status failed:", error);
      toast.error(error.response?.data?.message || "Mint status failed");
    }
  };

  const visibleProjects = useMemo(() => {
    return projects.filter((project) => {
      const tags = [
        formatCategory(project.category),
        ...(project.techStack || []),
      ].filter(Boolean);
      const categoryMatch =
        activeCategory === "All" || tags.includes(activeCategory);
      const queryMatch = `${project.title} ${project.description} ${getOwnerLabel(project.owner, project.ownershipWallet)}`
        .toLowerCase()
        .includes(query.toLowerCase());
      return categoryMatch && queryMatch;
    });
  }, [activeCategory, projects, query]);

  return (
    <section className="page-shell">
      <div className="page-head">
        <h1>Projects</h1>
        <p>Discover verified innovations, funding-ready ideas, and high-impact builds.</p>
      </div>

      <div className="glass-card toolbar">
        <div className="search-shell">
          <input
            type="search"
            placeholder="Search by title, owner..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <button type="button" className="ghost-btn"><HiFilter /> Filters</button>
      </div>

      <div className="tab-row">
        {categories.map((tab) => (
          <button
            key={tab}
            type="button"
            className={activeCategory === tab ? "tab-btn active" : "tab-btn"}
            onClick={() => setActiveCategory(tab)}
          >
            {tab}
          </button>
        ))}
      </div>

      {loading && <p className="muted">Loading projects...</p>}

      <div className="project-card-grid">
        {visibleProjects.map((project) => (
          <article key={project._id} className="glass-card project-card">
            <div className="project-card-head">
              <div>
                <h3>{project.title}</h3>
                <p>by {getOwnerLabel(project.owner, project.ownershipWallet)}</p>
              </div>
              <span className={`status-badge ${project.status === "pending" ? "funding" : ""}`}>
                {project.status || "verified"}
              </span>
            </div>
            <div className="tag-row">
              {[formatCategory(project.category), ...(project.techStack || [])].filter(Boolean).map((tag) => (
                <span key={tag} className="tag-pill">{tag}</span>
              ))}
            </div>
            <p>{project.description}</p>
            {project.txHash && <code>{project.txHash}</code>}
            <div className="project-stats">
              <span><HiEye /> {project.views || 0}</span>
              <span><HiHeart /> {project.likes?.length || 0}</span>
              <span>Votes {project.votes?.yes || 0}/{project.votes?.no || 0}</span>
              <span>Funds {project.funds || 0}</span>
            </div>
            <div className="form-actions">
              <button type="button" className="ghost-btn" onClick={() => handleLike(project._id)}>
                Like
              </button>
              <button type="button" className="ghost-btn" onClick={() => handleVote(project._id, "yes")}>
                Vote Yes
              </button>
              <button type="button" className="ghost-btn" onClick={() => handleFund(project._id)}>
                Fund
              </button>
              <button type="button" className="gradient-btn" onClick={() => handleMint(project._id)}>
                Mark Minted
              </button>
            </div>
          </article>
        ))}
      </div>

      {!loading && visibleProjects.length === 0 && (
        <div className="glass-card project-empty-state">
          <h3>No projects found</h3>
          <p>Publish a project to see it appear here in real time.</p>
        </div>
      )}
    </section>
  );
}

export default Projects;
