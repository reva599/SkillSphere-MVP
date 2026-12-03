import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { HiArrowLeft, HiArrowRight, HiCheckCircle, HiLightningBolt, HiUserAdd } from "react-icons/hi";
import { FaEthereum } from "react-icons/fa";
import { useAuth } from "../contexts/AuthContext";
import { useWallet } from "../contexts/WalletContext";
import { handleApiError } from "../services/api";

const initialForm = {
  name: "",
  email: "",
  password: "",
  confirmPassword: "",
};

const shortWallet = (address) => (
  address ? `${address.slice(0, 6)}...${address.slice(-4)}` : "Optional"
);

function Signup() {
  const { register } = useAuth();
  const { connectWallet, walletAddress, isConnecting } = useWallet();
  const navigate = useNavigate();
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(false);

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const validateForm = () => {
    if (form.name.trim().length < 2) return "Username must be at least 2 characters.";
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return "Enter a valid email address.";
    if (form.password.length < 8) return "Password must be at least 8 characters.";
    if (form.password !== form.confirmPassword) return "Passwords do not match.";
    return "";
  };

  const submitRegister = async (event) => {
    event.preventDefault();
    const validationMessage = validateForm();
    if (validationMessage) {
      toast.error(validationMessage);
      return;
    }

    setLoading(true);
    try {
      const response = await register({
        ...form,
        walletAddress: walletAddress || "",
      });
      toast.success(response.message || "Account created successfully. Please login.");
      navigate("/login", { replace: true });
    } catch (error) {
      toast.error(handleApiError(error, "Registration failed"));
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
            <p className="web3-kicker"><HiUserAdd /> Create Account</p>
            <h1>Start building with SkillSphere.</h1>
            <p>
              Create your profile first. You can connect MetaMask now or later from
              the dashboard when you need Web3 actions.
            </p>
          </div>
        </div>

        <section className="web3-auth-card">
          <div className="auth-card-glow" aria-hidden="true" />
          <div className="web3-card-head">
            <p className="eyebrow">Register</p>
            <h2>Create account</h2>
            <p>After registration, you will return to login.</p>
          </div>

          <form className="web3-admin-form" onSubmit={submitRegister}>
            <label>
              Username
              <input
                type="text"
                value={form.name}
                onChange={(event) => updateField("name", event.target.value)}
                placeholder="Your name"
                autoComplete="name"
                required
              />
            </label>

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
                placeholder="At least 8 characters"
                autoComplete="new-password"
                required
              />
            </label>

            <label>
              Confirm Password
              <input
                type="password"
                value={form.confirmPassword}
                onChange={(event) => updateField("confirmPassword", event.target.value)}
                placeholder="Repeat password"
                autoComplete="new-password"
                required
              />
            </label>

            <div className={`wallet-status-card ${walletAddress ? "connected" : ""}`}>
              <div className="wallet-status-icon">
                {walletAddress ? <HiCheckCircle /> : <FaEthereum />}
              </div>
              <div>
                <span>MetaMask Wallet</span>
                <strong>{shortWallet(walletAddress)}</strong>
                <small>Optional. You can connect wallet later in the dashboard.</small>
              </div>
            </div>

            <button type="button" className="web3-secondary-btn" onClick={connectWallet} disabled={loading || isConnecting}>
              {isConnecting && <span className="inline-spinner" />}
              {walletAddress ? "Reconnect MetaMask" : "Connect MetaMask"}
            </button>

            <button type="submit" className="web3-primary-btn" disabled={loading}>
              {loading && <span className="inline-spinner" />}
              {loading ? "Creating Account" : "Create Account"}
              {!loading && <HiArrowRight />}
            </button>
          </form>

          <div className="web3-auth-options">
            <Link to="/" className="auth-option-card">
              <span><HiArrowLeft /> Back Home</span>
              <small>Return to landing page</small>
            </Link>
            <Link to="/login" className="auth-option-card admin">
              <span>Sign In</span>
              <small>Already registered?</small>
            </Link>
          </div>
        </section>
      </section>
    </main>
  );
}

export default Signup;
