function About() {
  return (
    <section className="panel">
      <div className="panel-head">
        <h1>About SkillSphere</h1>
        <p>Decentralized project portfolio, governance, crowdfunding, and certification in one workflow.</p>
      </div>

      <div className="about-grid">
        <article className="list-card">
          <h3>What This Platform Solves</h3>
          <p>
            SkillSphere helps creators publish projects, track impact, raise support,
            govern decisions through DAO voting, and issue verifiable project certificates.
          </p>
        </article>

        <article className="list-card">
          <h3>Core Product Flow</h3>
          <p>
            1) Upload project and get generated Project ID.
            2) Use Project ID in crowdfunding campaigns.
            3) Issue certificates linked to that same Project ID.
            4) Verify and download certificate proof data.
          </p>
        </article>

        <article className="list-card">
          <h3>Backend + Smart Contracts</h3>
          <p>
            Backend APIs manage auth, projects, DAO proposals, funding records, and certificates.
            Smart contracts provide on-chain certificate hash storage and verification.
          </p>
        </article>

        <article className="list-card">
          <h3>Why Project IDs Matter</h3>
          <p>
            Project IDs are the common key joining project uploads, campaigns, and certificates.
            This ensures operations are tied to a concrete created project and remain traceable.
          </p>
        </article>
      </div>
    </section>
  );
}

export default About;
