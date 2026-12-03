import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  HiChartSquareBar,
  HiCollection,
  HiCurrencyDollar,
  HiDocumentText,
  HiIdentification,
  HiLogout,
  HiScale,
  HiUsers,
} from "react-icons/hi";
import { useAuth } from "../../contexts/AuthContext";
import { useWallet } from "../../contexts/WalletContext";

const adminNavItems = [
  { to: "/admin/dashboard", label: "Dashboard", icon: HiChartSquareBar, end: true },
  { to: "/admin/projects", label: "Projects", icon: HiCollection },
  { to: "/admin/users", label: "Users", icon: HiUsers },
  { to: "/admin/dao", label: "DAO", icon: HiScale },
  { to: "/admin/funding", label: "Funding", icon: HiCurrencyDollar },
  { to: "/admin/certificates", label: "Certificates", icon: HiIdentification },
  { to: "/admin/logs", label: "Logs", icon: HiDocumentText },
];

function AdminLayout() {
  const { logout, user } = useAuth();
  const { disconnectWallet } = useWallet();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    disconnectWallet();
    navigate("/", { replace: true });
  };

  return (
    <div className="admin-container">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <p className="eyebrow">SkillSphere</p>
          <h2>Admin Panel</h2>
          <span>{user?.email || user?.walletAddress || "Admin"}</span>
        </div>

        <nav className="admin-nav">
          {adminNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => (isActive ? "active admin-nav-item" : "admin-nav-item")}
              >
                <Icon />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <button type="button" className="admin-logout" onClick={handleLogout}>
          <HiLogout />
          <span>Logout</span>
        </button>
      </aside>

      <main className="admin-main">
        <Outlet />
      </main>
    </div>
  );
}

export default AdminLayout;
