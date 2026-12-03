import { FaCheckCircle, FaCoins, FaFileUpload } from "react-icons/fa";

function ActivitySection() {
  const activities = [
    {
      id: 1,
      icon: <FaFileUpload />,
      text: "You uploaded a new project",
      time: "2 hours ago",
    },
    {
      id: 2,
      icon: <FaCoins />,
      text: "Received 25 SKILL tokens",
      time: "5 hours ago",
    },
    {
      id: 3,
      icon: <FaCheckCircle />,
      text: "Your certificate was verified",
      time: "1 day ago",
    },
  ];

  return (
    <div className="activity-section">
      <div className="section-header">
        <h2>Recent Activity</h2>
      </div>

      <div className="activity-list">
        {activities.map((item) => (
          <div key={item.id} className="activity-card">
            <div className="activity-icon">{item.icon}</div>

            <div className="activity-content">
              <p>{item.text}</p>
              <span>{item.time}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default ActivitySection;
