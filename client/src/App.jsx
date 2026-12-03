import { BrowserRouter as Router, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { useEffect } from "react";
import Layout from "./components/layout/Layout";
import AdminLayout from "./components/admin/AdminLayout";
import ProtectedRoute from "./components/ProtectedRoute";
import AdminRoute from "./components/AdminRoute";
import { useAuth } from "./contexts/AuthContext";
import { setNavigate } from "./services/api";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Landing from "./pages/Landing";
import Dashboard from "./pages/Dashboard";
import Projects from "./pages/Projects";
import UploadProject from "./pages/UploadProject";
import DAO from "./pages/DAO";
import Crowdfunding from "./pages/Crowdfunding";
import Certificate from "./pages/Certificate";
import Verify from "./pages/Verify";
import IdeaCollaborator from "./pages/IdeaCollaborator";
import Profile from "./pages/Profile";
import AdminDashboard from "./pages/AdminDashboard";
import AdminAccess from "./pages/AdminAccess";

function RouterSideEffects() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    setNavigate(navigate);
  }, [navigate]);

  useEffect(() => {
    console.log("[ROUTE]", location.pathname);
  }, [location.pathname]);

  return null;
}

function App() {
  const { isAuthenticated, user } = useAuth();
  const hasAdminSession = isAuthenticated && String(user?.role || "").toUpperCase() === "ADMIN";

  return (
    <Router>
      <RouterSideEffects />
      <Routes>
        {/* PUBLIC ROUTES */}
        <Route path="/" element={<Landing />} />
        <Route path="/verify/:certificateId" element={<Verify />} />
        <Route
          path="/login"
          element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <Login />}
        />
        <Route
          path="/signup"
          element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <Signup />}
        />
        <Route
          path="/register"
          element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <Signup />}
        />
        <Route
          path="/admin/register"
          element={hasAdminSession ? <Navigate to="/admin/dashboard" replace /> : <AdminAccess />}
        />
        <Route
          path="/admin/login"
          element={hasAdminSession ? <Navigate to="/admin/dashboard" replace /> : <AdminAccess />}
        />

        {/* PROTECTED APP ROUTES */}
        <Route
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/projects" element={<Projects />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/upload" element={<UploadProject />} />
          <Route path="/dao" element={<DAO />} />
          <Route path="/crowdfunding" element={<Crowdfunding />} />
          <Route path="/ai-collaborator" element={<IdeaCollaborator />} />
          <Route path="/certificates" element={<Certificate />} />
        </Route>

        {/* ADMIN APP ROUTES */}
        <Route
          path="/admin"
          element={
            <AdminRoute>
              <AdminLayout />
            </AdminRoute>
          }
        >
          <Route index element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboard initialTab="dashboard" />} />
          <Route path="projects" element={<AdminDashboard initialTab="projects" />} />
          <Route path="users" element={<AdminDashboard initialTab="users" />} />
          <Route path="dao" element={<AdminDashboard initialTab="dao" />} />
          <Route path="funding" element={<AdminDashboard initialTab="funding" />} />
          <Route path="certificates" element={<AdminDashboard initialTab="certificates" />} />
          <Route path="logs" element={<AdminDashboard initialTab="logs" />} />
        </Route>

        {/* Backward-compatible aliases */}
        <Route path="/funding" element={<Navigate to="/crowdfunding" replace />} />
        <Route path="/certificate" element={<Navigate to="/certificates" replace />} />
        <Route path="/idea-collaborator" element={<Navigate to="/ai-collaborator" replace />} />
        <Route path="/wallet" element={<Navigate to="/profile" replace />} />
        <Route path="/nft" element={<Navigate to="/certificates" replace />} />
        <Route path="/verify" element={<Verify />} />

        <Route path="*" element={<PageNotFound />} />
      </Routes>
    </Router>
  );
}

function PageNotFound() {
  return (
    <main className="not-found-page">
      <section className="not-found-panel">
        <p className="eyebrow">404</p>
        <h1>Page Not Found</h1>
        <p className="subtext">The page you requested does not exist.</p>
      </section>
    </main>
  );
}

export default App;
