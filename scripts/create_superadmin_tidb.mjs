import mysql from "mysql2/promise";
import bcrypt from "bcrypt";
import { randomBytes } from "node:crypto";

async function main() {
  const email = "shivajitiwari@gmail.com";
  const password = "Pueblo421#";
  const fullName = "Shivaji Tiwari";
  const mobile = "9876543210";

  const c = await mysql.createConnection({
    host: "gateway01.ap-southeast-1.prod.aws.tidbcloud.com",
    port: 4000,
    user: "4Bde29HDUQeP3nY.okcredit_app",
    password: "4uh8u31wrC7xRiz9UwKZe7CtxSMk88jy",
    database: "okcredit",
    ssl: { rejectUnauthorized: true },
  });

  try {
    const [users] = await c.execute(
      "SELECT id, full_name, mobile FROM users WHERE email=?",
      [email.toLowerCase()],
    );
    const passwordHash = await bcrypt.hash(password, 10);
    let id;
    if (users.length) {
      const current = users[0];
      id = current.id;
      await c.execute(
        "UPDATE users SET full_name=?, mobile=?, password_hash=?, role='superadmin', is_legacy=0, password_reset_token=NULL, password_reset_expires=NULL, ledger_version=0 WHERE id=?",
        [fullName || current.full_name, mobile || current.mobile, passwordHash, id],
      );
      console.log("Updated superadmin:", email);
    } else {
      id = randomBytes(16).toString("hex");
      await c.execute(
        "INSERT INTO users(id, full_name, email, mobile, password_hash, is_legacy, role, ledger_version) VALUES(?,?,?,?,?,0,'superadmin',0)",
        [id, fullName, email.toLowerCase(), mobile, passwordHash],
      );
      console.log("Created superadmin:", email);
    }
    await c.execute("DELETE FROM sessions WHERE user_id=?", [id]);
    console.log("Superadmin account is ready. Sign in with this email and the supplied password.");
  } catch (e) {
    console.error("Error:", e.message);
    process.exitCode = 1;
  } finally {
    await c.end();
  }
}

main().catch(e => console.error("Failed:", e.message));