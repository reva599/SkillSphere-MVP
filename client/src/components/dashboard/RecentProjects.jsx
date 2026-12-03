import { FaExternalLinkAlt, FaHeart } from "react-icons/fa";

function RecentProjects() {
  const projects = [
    {
      id: 1,
      title: "AI Resume Analyzer",
      category: "AI / Web",
      likes: 124,
    },
    {
      id: 2,
      title: "Decentralized Voting DApp",
      category: "Blockchain",
      likes: 89,
    },
    {
      id: 3,
      title: "Skill NFT Marketplace",
      category: "Web3",
      likes: 156,
    },
  ];

  return (
    <div className="recent-projects">
      <div className="section-header">
        <h2>Recent Projects</h2>
        <span>View All</span>
      </div>

      <div className="projects-grid">
        {projects.map((project) => (
          <div key={project.id} className="project-card">
            <div className="project-top">
              <span className="project-category">
                {project.category}
              </span>
              <FaExternalLinkAlt className="project-link-icon" />
            </div>

            <h3>{project.title}</h3>

            <div className="project-footer">
              <span>
                <FaHeart /> {project.likes}
              </span>
              <button className="secondary-btn small-btn">
                View Details
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default RecentProjects;
