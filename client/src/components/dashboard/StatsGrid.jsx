import { FaProjectDiagram, FaEye, FaHeart, FaStar } from "react-icons/fa";

function StatsGrid() {
  const stats = [
    {
      title: "Total Projects",
      value: "12",
      icon: <FaProjectDiagram />,
    },
    {
      title: "Total Views",
      value: "1,248",
      icon: <FaEye />,
    },
    {
      title: "Total Likes",
      value: "342",
      icon: <FaHeart />,
    },
    {
      title: "Avg Rating",
      value: "4.6",
      icon: <FaStar />,
    },
  ];

  return (
    <div className="stats-grid">
      {stats.map((stat, index) => (
        <div key={index} className="stat-card">
          <div className="stat-icon">{stat.icon}</div>
          <div className="stat-content">
            <h3>{stat.value}</h3>
            <p>{stat.title}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

export default StatsGrid;
