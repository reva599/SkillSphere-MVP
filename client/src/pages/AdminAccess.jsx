import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import {
  HiArrowRight,
  HiKey,
  HiLightningBolt,
  HiLockClosed,
  HiMail,
  HiShieldCheck,
} from "react-icons/hi";
import { handleApiError } from "../services/api";
import { useAuth } from "../contexts/AuthContext";

function AdminAccess() {
  const navigate = useNavigate();
  const { adminLogin, loading } = useAuth();
  const [form, setForm] = useState({
    email: "",
    password: "",
    secretKey: "",
    rememberMe: false,
  });

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const submitAdminLogin = async (event) => {
    event.preventDefault();

    if (!form.email.trim()) {
      toast.error("Admin email is required.");
      return;
    }

    if (!form.password.trim() && !form.secretKey.trim()) {
      toast.error("Enter the admin password or secret key.");
      return;
    }

    try {
      await adminLogin({
        email: form.email.trim(),
        password: form.password,
        secretKey: form.secretKey,
        rememberMe: form.rememberMe,
      });
      toast.success("Admin login successful.");
      navigate("/admin/dashboard", { replace: true });
    } catch (error) {
      toast.error(handleApiError(error, "Admin login failed"));
    }
  };

  return (
    <main className="web3-auth-shell admin-auth-shell">
      <div className="auth-particles" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </div>

      <section className="web3-auth-stage admin-auth-stage">
        <div className="web3-auth-copy">
          <Link to="/" className="web3-brand" aria-label="SkillSphere home">
            <span className="web3-brand-mark"><HiLightningBolt /></span>
            <span>SkillSphere</span>
          </Link>

          <div className="web3-hero-copy">
            <p className="web3-kicker"><HiShieldCheck /> Admin Console</p>
            <h1>Command center for SkillSphere operations.</h1>
            <p>
              Secure role-based access for users, projects, crowdfunding,
              DAO proposals, certificates, and platform analytics.
            </p>
          </div>

          <div className="web3-proof-grid">
            <article>
              <HiLockClosed />
              <span>JWT protected</span>
            </article>
            <article>
              <HiKey />
              <span>Secret key fallback</span>
            </article>
            <article>
              <HiShieldCheck />
              <span>Admin role only</span>
            </article>
          </div>
        </div>

        <section className="web3-auth-card">
          <div className="auth-card-glow" aria-hidden="true" />
          <div className="web3-card-head">
            <p className="eyebrow">Secure Admin Login</p>
            <h2>Enter admin panel</h2>
            <p>Use the configured admin email with either password or secret key.</p>
          </div>

          <form onSubmit={submitAdminLogin} className="web3-admin-form">
            <label>
              Admin email
              <span className="input-with-icon">
                <HiMail />
                <input
                  type="email"
                  value={form.email}
                  onChange={(event) => updateField("email", event.target.value)}
                  placeholder="admin@skillsphere.com"
                  autoComplete="username"
                  required
                />
              </span>
            </label>

            <label>
              Admin password
              <span className="input-with-icon">
                <HiLockClosed />
                <input
                  type="password"
                  value={form.password}
                  onChange={(event) => updateField("password", event.target.value)}
                  placeholder="Enter admin password"
                  autoComplete="current-password"
                />
              </span>
            </label>

            <label>
              Admin secret key
              <span className="input-with-icon">
                <HiKey />
                <input
                  type="password"
                  value={form.secretKey}
                  onChange={(event) => updateField("secretKey", event.target.value)}
                  placeholder="Or use ADMIN_SECRET_KEY"
                  autoComplete="off"
                />
              </span>
            </label>

            <label className="remember-row">
              <input
                type="checkbox"
                checked={form.rememberMe}
                onChange={(event) => updateField("rememberMe", event.target.checked)}
              />
              Remember Me
            </label>

            <button type="submit" className="web3-primary-btn" disabled={loading}>
              {loading && <span className="inline-spinner" />}
              {loading ? "Verifying" : "Open Admin Dashboard"}
              {!loading && <HiArrowRight />}
            </button>
          </form>

          <div className="web3-auth-options single">
            <Link to="/login" className="auth-option-card">
              <span>User Login</span>
              <small>Return to normal SkillSphere access</small>
            </Link>
          </div>
        </section>
      </section>
    </main>
  );
}

export default AdminAccess;
