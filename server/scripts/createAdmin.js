require("dotenv").config();

const bcrypt = require("bcryptjs");
const User = require("../repositories/userRepository");
const { pool } = require("../config/db");

const main = async () => {
  const email = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const walletAddress = String(process.env.ADMIN_WALLET || "").trim().toLowerCase();
  const name = process.env.ADMIN_NAME || "SkillSphere Admin";

  if (!email || !password) throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD in server/.env");

  const passwordHash = await bcrypt.hash(password, 12);
  const existing = await User.findByEmail(email, { includePassword: true });
  const user = existing
    ? await User.updateById(existing._id, {
        name,
        email,
        password: passwordHash,
        walletAddress: /^0x[a-fA-F0-9]{40}$/.test(walletAddress) ? walletAddress : null,
        role: "ADMIN",
        isBlocked: false,
      })
    : await User.insert({
        name,
        email,
        password: passwordHash,
        walletAddress: /^0x[a-fA-F0-9]{40}$/.test(walletAddress) ? walletAddress : null,
        role: "ADMIN",
        isBlocked: false,
      });

  console.log(`Admin account ready: ${user.email}`);
};

main()
  .catch((error) => {
    console.error("Admin setup failed:", error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
