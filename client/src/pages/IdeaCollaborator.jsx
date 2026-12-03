import { useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { toast } from "react-toastify";
import { generateIdea, handleApiError } from "../services/api";

const sectionMap = [
  { key: "techStack", label: "Tech Stack" },
  { key: "architecture", label: "Architecture" },
  { key: "features", label: "Features" },
  { key: "roadmap", label: "Roadmap" },
  { key: "conceptsToLearn", label: "Concepts To Learn" },
  { key: "apiDesign", label: "API Design" },
];

function IdeaCollaborator() {
  const location = useLocation();
  const [idea, setIdea] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [rawOutput, setRawOutput] = useState("");
  const [notice, setNotice] = useState("");
  const [expanded, setExpanded] = useState(() => ({
    techStack: true,
    architecture: true,
    features: true,
    roadmap: true,
    conceptsToLearn: true,
    apiDesign: true,
  }));

  const hasResult = useMemo(() => Boolean(result), [result]);
  console.log(location.pathname);

  const runGeneration = async () => {
    if (!idea.trim()) {
      toast.error("Please enter your project idea first.");
      return;
    }

    setLoading(true);
    setNotice("");
    try {
      const response = await generateIdea({ idea });
      const payload = response.data || {};
      setRawOutput(payload.data || "");
      setResult(payload.plan || null);

      if (payload.fallback) {
        const retryText = payload.retryAfterSeconds
          ? ` Try again in about ${Math.ceil(payload.retryAfterSeconds / 60)} minute(s).`
          : " Try again after some time.";
        const message = `${payload.message || "AI service is temporarily unavailable."}${retryText}`;
        setNotice(message);
        toast.warn(message);
      } else {
        toast.success("AI plan generated successfully.");
      }
    } catch (error) {
      const message = handleApiError(error, "AI failed. Try again after some time.");
      setNotice(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const toggleSection = (key) => {
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <section className="page-shell">
      <div className="page-head">
        <h1>AI Idea Collaborator</h1>
        <p>Turn rough ideas into a complete product blueprint powered by AI.</p>
      </div>

      <div className="glass-card section-card">
        <label className="full-width">
          Project Idea
          <textarea
            rows={6}
            placeholder="Example: A decentralized marketplace for student innovation projects..."
            value={idea}
            onChange={(event) => setIdea(event.target.value)}
          />
        </label>

        <div className="form-actions">
          <button type="button" className="gradient-btn" onClick={runGeneration} disabled={loading}>
            {loading ? "Generating..." : "Generate Plan"}
          </button>
          <button type="button" className="ghost-btn" onClick={runGeneration} disabled={loading || !hasResult}>
            Regenerate
          </button>
        </div>
      </div>

      {loading && (
        <article className="glass-card section-card">
          <p className="muted">Thinking through architecture, features, and roadmap...</p>
        </article>
      )}

      {notice && !loading && (
        <article className="glass-card section-card">
          <p className="muted">{notice}</p>
        </article>
      )}

      {rawOutput && !hasResult && (
        <article className="glass-card section-card">
          <h2>Generated Plan</h2>
          <p style={{ whiteSpace: "pre-wrap" }}>{rawOutput}</p>
        </article>
      )}

      {hasResult && (
        <>
          <article className="glass-card section-card">
            <h2>Idea Explanation</h2>
            <p>{result.ideaExplanation}</p>
          </article>

          <div className="idea-sections-grid">
            {sectionMap.map((section) => (
              <article key={section.key} className="glass-card section-card">
                <div className="collapsible-head">
                  <h3>{section.label}</h3>
                  <button
                    type="button"
                    className="ghost-btn"
                    onClick={() => toggleSection(section.key)}
                  >
                    {expanded[section.key] ? "Hide" : "Show"}
                  </button>
                </div>
                {expanded[section.key] && (
                  <ul className="bullet-list">
                    {(result[section.key] || []).map((item, index) => (
                      <li key={`${section.key}-${index}`}>{item}</li>
                    ))}
                  </ul>
                )}
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

export default IdeaCollaborator;
