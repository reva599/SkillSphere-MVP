import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { HiArrowLeft, HiArrowRight, HiLightningBolt, HiLockClosed } from "react-icons/hi";
import { useAuth } from "../contexts/AuthContext";
import { handleApiError } from "../services/api";

function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const destination = location.state?.from?.pathname || "/dashboard";
  const [form, setForm] = useState({ email: "", password: "", rememberMe: false });
  const [loading, setLoading] = useState(false);

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const submitLogin = async (event) => {
    event.preventDefault();
    setLoading(true);
    try {
      await login(form);
      toast.success("Login successful");
      navigate(destination, { replace: true });
    } catch (error) {
      toast.error(handleApiError(error, "Login failed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="web3-auth-shell">
      <div className="auth-particles" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>

      <section className="web3-auth-stage login-auth-stage">
        <div className="web3-auth-copy">
          <Link to="/" className="web3-brand" aria-label="SkillSphere home">
            <span className="web3-brand-mark"><HiLightningBolt /></span>
            <span>SkillSphere</span>
          </Link>

          <div className="web3-hero-copy">
            <p className="web3-kicker"><HiLockClosed /> Secure Login</p>
            <h1>Welcome back to your innovation workspace.</h1>
            <p>
              Log in to manage projects, DAO proposals, crowdfunding campaigns,
              certificates, and your connected Web3 wallet.
            </p>
          </div>
        </div>

        <section className="web3-auth-card">
          <div className="auth-card-glow" aria-hidden="true" />
          <div className="web3-card-head">
            <p className="eyebrow">Account Login</p>
            <h2>Sign in</h2>
            <p>Use your SkillSphere account to continue to the dashboard.</p>
          </div>

          <form className="web3-admin-form" onSubmit={submitLogin}>
            <label>
              Email
              <input
                type="email"
                value={form.email}
                onChange={(event) => updateField("email", event.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </label>

            <label>
              Password
              <input
                type="password"
                value={form.password}
                onChange={(event) => updateField("password", event.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                required
              />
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
              {loading ? "Signing In" : "Login"}
              {!loading && <HiArrowRight />}
            </button>
          </form>

          <div className="web3-auth-options">
            <Link to="/" className="auth-option-card">
              <span><HiArrowLeft /> Back Home</span>
              <small>Return to landing page</small>
            </Link>
            <Link to="/register" className="auth-option-card admin">
              <span>Create Account</span>
              <small>New to SkillSphere?</small>
            </Link>
          </div>
        </section>
      </section>
    </main>
  );
}

export default Login;
