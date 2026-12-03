import { Link, NavLink } from "react-router-dom";
import {
  HiChartSquareBar,
  HiCollection,
  HiDocumentAdd,
  HiScale,
  HiCurrencyDollar,
  HiPhotograph,
  HiLightBulb,
  HiUserCircle,
  HiCog,
  HiX,
} from "react-icons/hi";
import { useAuth } from "../../contexts/AuthContext";

const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: HiChartSquareBar },
  { to: "/projects", label: "Projects", icon: HiCollection },
  { to: "/upload", label: "Upload Project", icon: HiDocumentAdd },
  { to: "/dao", label: "DAO", icon: HiScale },
  { to: "/crowdfunding", label: "Crowdfunding", icon: HiCurrencyDollar },
  { to: "/certificates", label: "Certificates", icon: HiPhotograph },
  { to: "/ai-collaborator", label: "AI Collaborator", icon: HiLightBulb },
  { to: "/profile", label: "Profile", icon: HiUserCircle },
];

function Sidebar({ collapsed, mobileOpen, onClose, onToggleCollapse }) {
  const { user } = useAuth();
  const role = String(user?.role || "USER").toUpperCase();
  const visibleNavItems =
    role === "ADMIN"
      ? [...navItems, { to: "/admin/dashboard", label: "Admin Panel", icon: HiCog }]
      : navItems;

  return (
    <>
      <div
        className={`sidebar-overlay ${mobileOpen ? "show" : ""}`}
        role="button"
        tabIndex={0}
        onClick={onClose}
        onKeyDown={(event) => event.key === "Enter" && onClose()}
      />
      <aside
        className={`ss-sidebar ${collapsed ? "collapsed" : ""} ${mobileOpen ? "open" : ""}`}
      >
        <div className="sidebar-top">
          <Link to="/dashboard" className="logo-link" aria-label="Go to dashboard">
            <h2 className="logo">SkillSphere</h2>
          </Link>
          <button type="button" className="icon-btn mobile-only" onClick={onClose}>
            <HiX />
          </button>
        </div>

        <button type="button" className="sidebar-collapse-btn" onClick={onToggleCollapse}>
          {collapsed ? "Expand" : "Collapse"}
        </button>

        <nav className="sidebar-nav">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onClose}
                className={({ isActive }) => (isActive ? "active nav-item" : "nav-item")}
              >
                <Icon />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </aside>
    </>
  );
}

export default Sidebar;
