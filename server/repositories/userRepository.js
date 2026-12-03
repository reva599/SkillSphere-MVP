const { pool } = require("../config/db");

const columns = {
  name: "name", email: "email", password: "password", walletAddress: "wallet_address",
  walletIdentities: "wallet_identities", role: "role", isBlocked: "is_blocked",
  verifiedContributor: "verified_contributor", reputation: "reputation", headline: "headline",
  phone: "phone", location: "location", organization: "organization", website: "website",
  github: "github", linkedin: "linkedin", bio: "bio", skills: "skills", interests: "interests",
  avatarUrl: "avatar_url",
};

const fromRow = (row) => row && ({
  _id: row.id, id: row.id, name: row.name, email: row.email, password: row.password,
  walletAddress: row.wallet_address, walletIdentities: row.wallet_identities,
  role: row.role, isBlocked: row.is_blocked, verifiedContributor: row.verified_contributor,
  reputation: row.reputation, headline: row.headline, phone: row.phone,
  location: row.location, organization: row.organization, website: row.website,
  github: row.github, linkedin: row.linkedin, bio: row.bio, skills: row.skills,
  interests: row.interests, avatarUrl: row.avatar_url,
  createdAt: row.created_at, updatedAt: row.updated_at,
});

const insert = async (user) => {
  const keys = Object.keys(user).filter((key) => columns[key]);
  const values = keys.map((key) => user[key] === undefined ? null : user[key]);
  const sqlColumns = keys.map((key) => columns[key]);
  const placeholders = keys.map((_, index) => `$${index + 1}`);
  const jsonFields = new Set(["walletIdentities", "reputation", "skills", "interests"]);
  const castPlaceholders = placeholders.map((placeholder, index) =>
    jsonFields.has(keys[index]) ? `${placeholder}::jsonb` : placeholder
  );
  const result = await pool.query(
    `INSERT INTO users (${sqlColumns.join(", ")}) VALUES (${castPlaceholders.join(", ")}) RETURNING *`,
    values.map((value, index) => jsonFields.has(keys[index]) ? JSON.stringify(value) : value)
  );
  const created = fromRow(result.rows[0]);
  if (created) delete created.password;
  return created;
};

const findById = async (id, { includePassword = false } = {}) => {
  const result = await pool.query("SELECT * FROM users WHERE id = $1", [String(id)]);
  const user = fromRow(result.rows[0]);
  if (user && !includePassword) delete user.password;
  return user;
};

const findByEmail = async (email, { includePassword = false } = {}) => {
  const result = await pool.query("SELECT * FROM users WHERE email = $1", [String(email).toLowerCase()]);
  const user = fromRow(result.rows[0]);
  if (user && !includePassword) delete user.password;
  return user;
};

const updateById = async (id, fields) => {
  const keys = Object.keys(fields).filter((key) => columns[key]);
  if (!keys.length) return findById(id);
  const jsonFields = new Set(["walletIdentities", "reputation", "skills", "interests"]);
  const assignments = keys.map((key, index) =>
    `${columns[key]} = $${index + 1}${jsonFields.has(key) ? "::jsonb" : ""}`
  );
  const values = keys.map((key) => jsonFields.has(key) ? JSON.stringify(fields[key]) : fields[key]);
  values.push(String(id));
  const result = await pool.query(
    `UPDATE users SET ${assignments.join(", ")}, updated_at = now() WHERE id = $${values.length} RETURNING *`,
    values
  );
  const user = fromRow(result.rows[0]);
  if (user) delete user.password;
  return user;
};

const listAll = async () => {
  const result = await pool.query("SELECT * FROM users ORDER BY created_at DESC");
  return result.rows.map((row) => { const user = fromRow(row); delete user.password; return user; });
};

const findAdminExceptWallet = async (wallet) => {
  const result = await pool.query("SELECT * FROM users WHERE role='ADMIN' AND wallet_address IS DISTINCT FROM $1 LIMIT 1", [wallet]);
  const user = fromRow(result.rows[0]);
  if (user) delete user.password;
  return user;
};

const findByWallet = async (wallet) => {
  const result = await pool.query("SELECT * FROM users WHERE wallet_address=$1 LIMIT 1", [String(wallet).toLowerCase()]);
  const user = fromRow(result.rows[0]);
  if (user) delete user.password;
  return user;
};

const deleteById = async (id) => {
  const result = await pool.query("DELETE FROM users WHERE id=$1 RETURNING id", [String(id)]);
  return result.rowCount > 0;
};

module.exports = { insert, findById, findByEmail, updateById, listAll, findAdminExceptWallet, findByWallet, deleteById, fromRow };
