import { Navigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

function AdminRoute({ children }) {
  const { isAuthenticated, user } = useAuth();
  const isAdmin = String(user?.role || "").toUpperCase() === "ADMIN";

  if (!isAuthenticated) return <Navigate to="/admin/login" replace />;
  if (!isAdmin) {
    return (
      <main className="admin-denied">
        <section className="glass-card section-card">
          <h1>Access Denied: Admin Only</h1>
          <p className="muted">This area is restricted to SkillSphere administrators.</p>
        </section>
      </main>
    );
  }

  return children;
}

export default AdminRoute;
