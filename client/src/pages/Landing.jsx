import { Link } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  HiLightningBolt,
  HiChip,
  HiShieldCheck,
  HiScale,
  HiCurrencyDollar,
} from "react-icons/hi";
import { FaXTwitter, FaLinkedinIn, FaGithub } from "react-icons/fa6";
import { HiOutlineMenuAlt3, HiX } from "react-icons/hi";

const features = [
  {
    icon: HiChip,
    title: "AI Idea Generator",
    description:
      "Turn raw concepts into structured project plans with AI-assisted validation and next-step guidance.",
  },
  {
    icon: HiShieldCheck,
    title: "Blockchain Ownership",
    description:
      "Mint tamper-proof NFT certificates that verify project originality, ownership, and milestone history.",
  },
  {
    icon: HiScale,
    title: "DAO Governance",
    description:
      "Collaborate through transparent proposal voting, community decision-making, and on-chain accountability.",
  },
  {
    icon: HiCurrencyDollar,
    title: "Crowdfunding Support",
    description:
      "Launch campaigns, unlock community-backed funding, and track support with real-time trust signals.",
  },
];

function Landing() {
  const ctaRef = useRef(null);
  const [ctaVisible, setCtaVisible] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("hero");

  const scrollToSection = (sectionId) => {
    setMenuOpen(false);
    document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  useEffect(() => {
    if (!ctaRef.current) return undefined;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setCtaVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.25 }
    );

    observer.observe(ctaRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const sections = ["features", "about"];
    const observer = new IntersectionObserver(
      (entries) => {
        const activeEntry = entries.find((entry) => entry.isIntersecting);
        if (activeEntry?.target?.id) setActiveSection(activeEntry.target.id);
      },
      { rootMargin: "-35% 0px -55% 0px", threshold: 0.1 }
    );

    sections.forEach((sectionId) => {
      const section = document.getElementById(sectionId);
      if (section) observer.observe(section);
    });

    return () => observer.disconnect();
  }, []);

  return (
    <div className="ss-landing">
      <div className="ss-landing-glow ss-landing-glow-left" />
      <div className="ss-landing-glow ss-landing-glow-right" />

      <header className="ss-landing-nav">
        <Link to="/" className="ss-brand" aria-label="SkillSphere home">
          <HiLightningBolt />
          <span>SkillSphere</span>
        </Link>

        <button
          type="button"
          className="ss-menu-toggle"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          {menuOpen ? <HiX /> : <HiOutlineMenuAlt3 />}
        </button>

        <nav className={`ss-nav-links ${menuOpen ? "open" : ""}`}>
          <button
            type="button"
            className={activeSection === "features" ? "active" : ""}
            onClick={() => scrollToSection("features")}
          >
            Features
          </button>
          <button
            type="button"
            className={activeSection === "about" ? "active" : ""}
            onClick={() => scrollToSection("about")}
          >
            About
          </button>
          <Link to="/login" className="ss-btn ss-btn-outline">
            Sign In
          </Link>
          <Link to="/login" className="ss-btn ss-btn-gradient">
            Get Started
          </Link>
        </nav>
      </header>

      <motion.main
        className="ss-hero"
        id="hero"
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: "easeOut" }}
      >
        <span className="ss-pill">AI-Powered Web3 Platform</span>
        <h1>Build. Validate. Innovate.</h1>
        <p>
          SkillSphere empowers students to build and showcase innovative projects with
          blockchain-secured ownership, AI-driven collaboration, and community-powered
          funding.
        </p>
        <div className="ss-hero-actions">
          <Link to="/login" className="ss-btn ss-btn-gradient ss-btn-large">
            Start Building
          </Link>
          <button type="button" className="ss-btn ss-btn-glass ss-btn-large" onClick={() => scrollToSection("features")}>
            Explore Features
          </button>
        </div>
      </motion.main>

      <motion.section
        className="ss-stats glass-card"
        initial={{ opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.4 }}
        transition={{ duration: 0.45 }}
      >
        <article className="ss-stat">
          <h3>10K+</h3>
          <p>Active Projects</p>
        </article>
        <article className="ss-stat">
          <h3>5K+</h3>
          <p>NFT Certificates</p>
        </article>
        <article className="ss-stat">
          <h3>$2M+</h3>
          <p>Crowdfunded</p>
        </article>
      </motion.section>

      <section id="features" className="ss-features">
        {features.map((feature, index) => {
          const Icon = feature.icon;
          return (
            <motion.article
              className="ss-feature-card glass-card"
              key={feature.title}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.45, delay: index * 0.06 }}
            >
              <div className="ss-feature-icon">
                <Icon />
              </div>
              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
            </motion.article>
          );
        })}
      </section>

      <motion.section
        ref={ctaRef}
        className={`ss-cta-card glass-card ${ctaVisible ? "in-view" : ""}`}
        initial={{ opacity: 0, scale: 0.98 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: true, amount: 0.35 }}
        transition={{ duration: 0.45 }}
      >
        <h2>Ready to Transform Your Ideas?</h2>
        <p>
          Join thousands of students already building, validating, and growing their
          projects on SkillSphere.
        </p>
        <Link to="/login" className="ss-btn ss-btn-gradient ss-btn-large ss-cta-btn">
          Get Started
        </Link>
      </motion.section>

      <footer className="ss-footer-wrap" id="about">
        <div className="ss-footer">
          <div>
            <p className="ss-footer-brand">
              <HiLightningBolt />
              <span>SkillSphere</span>
            </p>
            <p className="ss-footer-tagline">
              Empowering the next generation of innovators through Web3 and AI.
            </p>
          </div>

          <div className="ss-footer-col">
            <h4>Platform</h4>
            <a href="#features">Features</a>
            <Link to="/crowdfunding">Pricing</Link>
            <Link to="/certificates">Security</Link>
          </div>

          <div className="ss-footer-col">
            <h4>Resources</h4>
            <Link to="/ai-collaborator">Documentation</Link>
            <Link to="/projects">Tutorials</Link>
            <Link to="/dao">Guides</Link>
          </div>

          <div className="ss-footer-col">
            <h4>Company</h4>
            <a href="#about">About</a>
            <Link to="/projects">Blog</Link>
            <a href="mailto:hello@skillsphere.ai">Contact</a>
          </div>
        </div>

        <div className="ss-footer-bottom">
          <p>© 2026 SkillSphere. All rights reserved.</p>
          <div className="ss-footer-socials">
            <Link to="/" aria-label="SkillSphere on X">
              <FaXTwitter />
            </Link>
            <Link to="/" aria-label="SkillSphere on LinkedIn">
              <FaLinkedinIn />
            </Link>
            <Link to="/" aria-label="SkillSphere on GitHub">
              <FaGithub />
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default Landing;
