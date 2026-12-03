import { Link } from "react-router-dom";

export default function Sidebar() {
  return (
    <div className="sidebar">
      <h2>SkillSphere</h2>

      <ul>
        <li><Link to="/dashboard">Dashboard</Link></li>
        <li><Link to="/projects">Projects</Link></li>
        <li><Link to="/upload">Create Project</Link></li>
        <li><Link to="/dao">DAO</Link></li>
        <li><Link to="/crowdfunding">Crowdfunding</Link></li>
        <li><Link to="/certificates">Certificates</Link></li>
        <li><Link to="/ai-collaborator">AI Collaborator</Link></li>
        <li><Link to="/profile">Profile</Link></li>
      </ul>
    </div>
  );
}
