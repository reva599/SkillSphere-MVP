const { Pool } = require("pg");

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL must be configured in server/.env.");

const pool = new Pool({
  connectionString,
  ssl: process.env.PGSSL === "true" || /sslmode=require/i.test(connectionString || "")
    ? { rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== "false" }
    : undefined,
  max: Number(process.env.PGPOOL_MAX) || 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  application_name: "skillsphere-api",
});

let lastConnectionError = null;
let connected = false;

pool.on("error", (error) => {
  lastConnectionError = error.message;
  connected = false;
  console.error("Unexpected PostgreSQL pool error:", error.message);
});

const connectDB = async () => {
  try {
    const result = await pool.query("SELECT current_database() AS database, current_user AS user");
    connected = true;
    lastConnectionError = null;
    console.log(`PostgreSQL connected: ${result.rows[0].database}`);
    return true;
  } catch (error) {
    connected = false;
    lastConnectionError = error.message;
    console.error("PostgreSQL connection error:", error.message);
    return false;
  }
};

const getDatabaseStatus = () => ({
  connected,
  database: "postgresql",
  target: process.env.DATABASE_URL ? "configured DATABASE_URL" : "local skillsphere database",
  lastConnectionError,
});

module.exports = { pool, connectDB, getDatabaseStatus };
