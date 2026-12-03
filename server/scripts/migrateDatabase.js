require("dotenv").config();

const fs = require("fs");
const path = require("path");
const { pool } = require("../config/db");

const run = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);

  const migrationDirectory = path.join(__dirname, "..", "migrations");
  const files = fs.readdirSync(migrationDirectory)
    .filter((file) => /^\d+_.+\.sql$/.test(file))
    .sort();

  for (const file of files) {
    const existing = await pool.query("SELECT 1 FROM schema_migrations WHERE version = $1", [file]);
    if (existing.rowCount) continue;

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(fs.readFileSync(path.join(migrationDirectory, file), "utf8"));
      await client.query("INSERT INTO schema_migrations(version) VALUES ($1)", [file]);
      await client.query("COMMIT");
      console.log(`Applied PostgreSQL migration ${file}`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
};

run()
  .catch((error) => {
    console.error("PostgreSQL migration failed:", error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
