require("dotenv").config();

const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const http = require("http");

const { connectDB } = require("./config/db");
const { initSocket } = require("./config/socket");
const { initDaoEventBridge } = require("./services/daoEventBridge");
const { initCrowdfundingEventBridge } = require("./services/crowdfundingEventBridge");
const { checkBlockchainHealth, validateBlockchainEnvironment } = require("./services/ganacheProvider");
const { errorHandler } = require("./middleware/errorHandler");
const { rateLimiter, sanitizeRequest, securityHeaders } = require("./middleware/securityMiddleware");
const { requireDatabase } = require("./middleware/dbReady");

// Route imports
const authRoutes = require("./routes/auth");
const projectRoutes = require("./routes/project");
const daoRoutes = require("./routes/dao");
const certificateRoutes = require("./routes/certificate");
const fundingRoutes = require("./routes/funding");
const contributeRoutes = require("./routes/contribute");
const ipfsRoutes = require("./routes/ipfs");
const aiRoutes = require("./routes/aiRoutes");
const adminRoutes = require("./routes/admin");
const analyticsRoutes = require("./routes/analytics");

const app = express();
const server = http.createServer(app);
const allowedOrigins = (
  process.env.CLIENT_URLS ||
  process.env.CLIENT_URL ||
  "http://localhost:5173,http://localhost:5174"
)
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);

/* ===========================
   TRUST PROXY (for deployment)
=========================== */
app.set("trust proxy", 1);

/* ===========================
   CORS CONFIG
=========================== */
app.use(
  cors({
    origin: (origin, callback) => {
      const isLocalhost =
        typeof origin === "string" &&
        /^http:\/\/localhost:\d{2,5}$/i.test(origin);

      if (!origin || allowedOrigins.includes(origin) || isLocalhost) {
        return callback(null, true);
      }

      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  })
);

/* ===========================
   MIDDLEWARE
=========================== */
app.use(morgan("combined")); // HTTP request logging
app.use(express.json({ limit: "500mb" }));
app.use(express.urlencoded({ limit: "500mb", extended: true }));
app.use(securityHeaders);
app.use(rateLimiter);
app.use(sanitizeRequest);
app.use("/api", requireDatabase);

/* ===========================
   ROUTES
=========================== */
app.use("/api/auth", authRoutes);
app.use("/api/project", projectRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/submitProject", projectRoutes);
app.use("/api/dao", daoRoutes);
app.use("/api/certificates", certificateRoutes);
app.use("/api/funding", fundingRoutes);
app.use("/api/crowdfunding", fundingRoutes);
app.use("/api/contribute", contributeRoutes);
app.use("/api/ipfs", ipfsRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/analytics", analyticsRoutes);

/* ===========================
   HEALTH CHECK
=========================== */
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "SkillSphere API Running 🚀",
  });
});

/* ===========================
   404 HANDLER
=========================== */
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

/* ===========================
   GLOBAL ERROR HANDLER
=========================== */
app.use(errorHandler);

const PORT = Number(process.env.PORT) || 5000;
initSocket(server, allowedOrigins);

const startServer = (preferredPort = PORT) => {
  server.listen(preferredPort, () => {
    console.log(`✅ Server running on http://localhost:${preferredPort}`);
    console.log(`📊 Environment: ${process.env.NODE_ENV || "development"}`);
  });

  server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      const fallbackPort = preferredPort + 1;
      console.error(`❌ Port ${preferredPort} is already in use. Retrying on ${fallbackPort}...`);
      startServer(fallbackPort);
    } else {
      console.error("❌ Server error:", err);
    }
  });
};

const bootstrapSafely = async () => {
  try {
    const connected = await connectDB();
    if (!connected) {
    console.warn("PostgreSQL not connected. API is up, but DB-backed routes may return 503.");
    }
  } catch (error) {
    console.error("PostgreSQL startup failed:", error?.message || error);
  }

  try {
    validateBlockchainEnvironment();
    await checkBlockchainHealth();
  } catch (error) {
    console.error("Blockchain startup check failed:", error?.message || error);
  }

  try {
    initDaoEventBridge();
    initCrowdfundingEventBridge();
  } catch (error) {
    console.error("Blockchain event listener startup failed:", error?.message || error);
  }

  startServer();
};

const gracefulShutdown = (signal) => {
  console.log(`\n${signal} received. Shutting down...`);
  if (!server) return;
  server.close(() => {
    console.log("✅ Server closed");
  });
};

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));
process.on("unhandledRejection", (reason) => {
  console.error("Unhandled Rejection:", reason);
});
process.on("uncaughtException", (error) => {
  console.error("Uncaught Exception:", error);
});

bootstrapSafely();
