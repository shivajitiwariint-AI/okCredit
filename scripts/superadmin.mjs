import dotenv from "dotenv";
import mysql from "mysql2/promise";
import bcrypt from "bcrypt";
import { randomBytes } from "node:crypto";

dotenv.config({ path: ".env.local" });
const [emailArg, password, fullNameArg, mobileArg] = process.argv.slice(2);
if (!emailArg || !password) {
  console.error(
    'Usage: node scripts/superadmin.mjs <email> <password> [full name] [mobile]',
  );
  process.exit(1);
}
const email = emailArg.trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("A valid email is required.");
  process.exit(1);
}
if (password.length < 8 || password.length > 200) {
  console.error("Password must be between 8 and 200 characters.");
  process.exit(1);
}
const {
  DB_HOST: host = "127.0.0.1",
  DB_PORT: port = "3306",
  DB_USER: user = "root",
  DB_PASSWORD: dbPassword = "",
  DB_NAME: database = "ok_credit_v1",
} = process.env;
if (!["127.0.0.1", "localhost"].includes(host)) {
  console.error("Refusing to update a non-local database.");
  process.exit(1);
}
if (!database) {
  console.error("DB_NAME is required in .env.local.");
  process.exit(1);
}

const c = await mysql.createConnection({
  host,
  port,
  user,
  password: dbPassword,
  database,
  dateStrings: true,
});
try {
  const [columns] = await c.query("SHOW COLUMNS FROM users LIKE 'role'");
  if (!columns.length) {
    await c.query(
      "ALTER TABLE users ADD COLUMN role ENUM('user','superadmin') NOT NULL DEFAULT 'user'",
    );
    console.log("Added users.role column.");
  }
  const fullName = fullNameArg?.trim() || "";
  const mobile = mobileArg?.trim() || "";
  await c.beginTransaction();
  try {
    const [users] = await c.execute(
      "SELECT id,full_name,mobile FROM users WHERE email=? FOR UPDATE",
      [email],
    );
    const passwordHash = await bcrypt.hash(password, 10);
    let id;
    if (users.length) {
      const current = users[0];
      id = current.id;
      const nextName = fullName || current.full_name;
      const nextMobile = mobile || current.mobile;
      const [duplicate] = await c.execute(
        "SELECT id FROM users WHERE mobile=? AND id<>? LIMIT 1",
        [nextMobile, id],
      );
      if (duplicate.length)
        throw Error("Mobile number already belongs to another account");
      await c.execute(
        "UPDATE users SET full_name=?,mobile=?,password_hash=?,role='superadmin',is_legacy=0,password_reset_token=NULL,password_reset_expires=NULL WHERE id=?",
        [nextName, nextMobile, passwordHash, id],
      );
      console.log("Updated superadmin:", email);
    } else {
      if (!fullName) throw Error("Full name is required for a new superadmin");
      if (!mobile) throw Error("Mobile number is required for a new superadmin");
      const [duplicate] = await c.execute(
        "SELECT id FROM users WHERE mobile=? OR email=? LIMIT 1",
        [mobile, email],
      );
      if (duplicate.length) throw Error("Email or mobile already registered");
      id = randomBytes(16).toString("hex");
      await c.execute(
        "INSERT INTO users(id,full_name,email,mobile,password_hash,is_legacy,role) VALUES(?,?,?,?,?,0,'superadmin')",
        [id, fullName, email, mobile, passwordHash],
      );
      console.log("Created superadmin:", email);
    }
    await c.execute("DELETE FROM sessions WHERE user_id=?", [id]);
    await c.commit();
    console.log(
      "Superadmin account is ready. Sign in with this email and the supplied password.",
    );
  } catch (e) {
    await c.rollback();
    throw e;
  }
} catch (e) {
  if (e.code === "ER_DUP_ENTRY")
    console.error("Email or mobile already registered.");
  else console.error(e.message);
  process.exitCode = 1;
} finally {
  await c.end();
}
