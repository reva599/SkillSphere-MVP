const MODEL = process.env.GEMINI_MODEL || "gemini-1.5-flash";
const FALLBACK_MODELS = ["gemini-1.5-flash", "gemini-2.0-flash"];
const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);
const RETRY_DELAY_MS = Number(process.env.GEMINI_RETRY_DELAY_MS) || 1200;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const buildPrompt = (idea) => `You are an expert product architect for Web3 SaaS.
Given the user idea below, return a practical implementation plan.

User idea:
${idea}`;

const promptTemplates = {
  idea: (input) => `Generate 5 startup-grade Web3 project ideas for this domain. Include users, core workflow, blockchain proof, and MVP scope.\n\nDomain:\n${input}`,
  proposal: (input) => `Draft a DAO proposal with title, rationale, scope, risks, voting criteria, and success metrics.\n\nContext:\n${input}`,
  mentor: (input) => `Act as a concise product mentor. Give prioritized feedback, next actions, and validation questions.\n\nProject:\n${input}`,
  debugging: (input) => `Analyze this technical issue and suggest likely causes, debugging steps, and safe fixes.\n\nIssue:\n${input}`,
  innovation: (input) => `Recommend innovation improvements across UX, AI, blockchain, funding, and go-to-market.\n\nProject:\n${input}`,
  collaboration: (input) => `Create a collaboration plan with roles, milestones, meeting cadence, and handoff artifacts.\n\nTeam/project:\n${input}`,
  certificate: (input) => `Write a professional certificate summary for a blockchain-verifiable academic innovation credential.\n\nEvidence:\n${input}`,
};

const buildFallbackPlan = (idea) => `Basic project plan for: ${idea}

1. Define the problem
- Write the target users, their pain points, and the success criteria.
- List the core workflows the first version must support.

2. Design the architecture
- Build a React frontend with clear pages for discovery, creation, progress, and review.
- Use a Node.js/Express API for authentication, project data, and AI-assisted planning.
- Store user, project, and activity data in PostgreSQL.

3. Implement core modules
- Authentication and profile management.
- Project/idea creation and editing.
- Plan generation with graceful AI fallback.
- Dashboard views for progress, submissions, and status.

4. Validate and iterate
- Add form validation, loading states, and friendly error messages.
- Test the API routes and the main user journey.
- Collect user feedback and improve the plan structure.

5. Launch safely
- Configure environment variables, logging, and deployment settings.
- Add rate limits and retry behavior for external AI calls.
- Monitor AI failures and retry after some time when provider limits reset.`;

const getSafeErrorDetail = (payload) =>
  payload?.error?.message ||
  payload?.message ||
  payload?.raw ||
  "AI provider request failed.";

const isQuotaError = (status, payload, error) => {
  const text = [
    status,
    payload?.error?.status,
    payload?.error?.message,
    payload?.message,
    payload?.raw,
    error?.message,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return status === 429 || text.includes("quota") || text.includes("rate limit");
};

const createFallbackResponse = ({
  idea,
  statusCode = 200,
  message = "AI service is temporarily unavailable. Showing a basic plan instead. Try again after some time.",
  reason = "provider_error",
  retryAfterSeconds = 60,
}) => ({
  statusCode,
  body: {
    success: true,
    fallback: true,
    reason,
    message,
    retryAfterSeconds,
    data: buildFallbackPlan(idea),
  },
});

const callGemini = async (modelName, prompt) => {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": process.env.GEMINI_API_KEY,
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [{ text: prompt }],
        },
      ],
    }),
  });

  const rawText = await response.text();
  let payload;
  try {
    payload = rawText ? JSON.parse(rawText) : {};
  } catch {
    payload = { raw: rawText };
  }

  return { response, payload };
};

exports.generateIdeaPlan = async (req, res) => {
  try {
    const { idea } = req.body || {};
    const trimmedIdea = typeof idea === "string" ? idea.trim() : "";

    if (!trimmedIdea) {
      return res.status(400).json({
        success: false,
        message: "Idea is required.",
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      console.warn("GEMINI_API_KEY is not configured. Returning fallback plan.");
      const fallback = createFallbackResponse({
        idea: trimmedIdea,
        message: "AI is not configured yet. Showing a basic plan instead.",
        reason: "missing_api_key",
      });
      return res.status(fallback.statusCode).json(fallback.body);
    }

    const modelCandidates = Array.from(new Set([MODEL, ...FALLBACK_MODELS]));
    let lastStatus = null;
    let lastPayload = null;

    for (const modelName of modelCandidates) {
      let response = null;
      let payload = null;

      for (let attempt = 1; attempt <= 2; attempt += 1) {
        ({ response, payload } = await callGemini(modelName, buildPrompt(trimmedIdea)));
        lastStatus = response.status;
        lastPayload = payload;

        if (response.ok) {
          const generatedText =
            payload?.candidates?.[0]?.content?.parts?.map((part) => part?.text || "").join("\n").trim() ||
            "";

          if (!generatedText) {
            console.warn("Gemini returned an empty response. Returning fallback plan.");
            const fallback = createFallbackResponse({
              idea: trimmedIdea,
              message: "AI returned an empty response. Showing a basic plan instead.",
              reason: "empty_response",
            });
            return res.status(fallback.statusCode).json(fallback.body);
          }

          return res.status(200).json({
            success: true,
            fallback: false,
            data: generatedText,
          });
        }

        const safeDetail = getSafeErrorDetail(payload);
        console.warn(
          `Gemini request failed: status=${response.status} model=${modelName} attempt=${attempt} detail=${safeDetail}`
        );

        if (attempt === 1 && RETRYABLE_STATUSES.has(response.status)) {
          await wait(RETRY_DELAY_MS);
          continue;
        }

        break;
      }

      if (lastStatus !== 404) break;
    }

    if (isQuotaError(lastStatus, lastPayload)) {
      const fallback = createFallbackResponse({
        idea: trimmedIdea,
        statusCode: 200,
        message: "AI service limit reached. Showing a basic plan instead. Try again after some time.",
        reason: "quota_exceeded",
        retryAfterSeconds: 300,
      });
      return res.status(fallback.statusCode).json(fallback.body);
    }

    if (lastStatus === 401 || lastStatus === 403) {
      const fallback = createFallbackResponse({
        idea: trimmedIdea,
        message: "AI key is invalid or restricted. Showing a basic plan instead.",
        reason: "invalid_api_key",
      });
      return res.status(fallback.statusCode).json(fallback.body);
    }

    const fallback = createFallbackResponse({
      idea: trimmedIdea,
      message: "AI generation is unavailable right now. Showing a basic plan instead. Try again after some time.",
      reason: "provider_error",
    });
    return res.status(fallback.statusCode).json(fallback.body);
  } catch (error) {
    console.error("generateIdeaPlan error:", error);
    const { idea } = req.body || {};
    const fallback = createFallbackResponse({
      idea: typeof idea === "string" && idea.trim() ? idea.trim() : "your project idea",
      statusCode: 200,
      message: "AI generation failed, so we created a basic plan instead. Try again after some time.",
      reason: isQuotaError(null, null, error) ? "quota_exceeded" : "server_error",
    });
    return res.status(fallback.statusCode).json(fallback.body);
  }
};

exports.generateAssistantResponse = async (req, res) => {
  const { type = "idea", input = "" } = req.body || {};
  const safeType = String(type).toLowerCase();
  const trimmedInput = String(input || req.body?.idea || "").trim();
  const template = promptTemplates[safeType];

  if (!template) {
    return res.status(400).json({
      success: false,
      message: "Unsupported AI assistant type.",
      supportedTypes: Object.keys(promptTemplates),
    });
  }

  req.body.idea = template(trimmedInput || "SkillSphere Web3 innovation project");
  return exports.generateIdeaPlan(req, res);
};
