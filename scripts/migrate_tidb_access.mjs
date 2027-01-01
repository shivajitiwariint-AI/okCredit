import mysql from "mysql2/promise";
import fs from "node:fs";

const mode = process.argv[2] || "preview"; // preview | apply
if (!["preview", "apply"].includes(mode)) throw new Error("Use: node scripts/migrate_tidb_access.mjs [preview|apply]");
const url = process.env.DATABASE_URL || process.env.TIDB_ADMIN_URL;
if (!url) throw new Error("DATABASE_URL or TIDB_ADMIN_URL must be set");

const u = new URL(url);
const conn = await mysql.createConnection({
  host: u.hostname,
  port: Number(u.port || 4000),
  user: decodeURIComponent(u.username || ""),
  password: decodeURIComponent(u.password || ""),
  database: (u.pathname || "/okcredit").replace(/^\//, "") || "okcredit",
  ssl: { minVersion: "TLSv1.2", rejectUnauthorized: true },
  multipleStatements: true,
});

try {
  for (const file of ["database/access_management.sql", "database/push_subscriptions.sql"]) {
    const sql = fs.readFileSync(file, "utf8");
    await conn.query(sql);
    console.log("Applied schema:", file);
  }

  const [users] = await conn.query("SELECT id, role, email, full_name, created_at FROM users ORDER BY created_at ASC, id ASC");
  const [missing] = await conn.query(`
    SELECT u.id, u.role, u.email, u.full_name FROM users u
    LEFT JOIN user_access a ON a.user_id = u.id
    WHERE u.role = 'user' AND a.user_id IS NULL
    ORDER BY u.created_at ASC, u.id ASC
  `);
  console.log("Accounts:", users.length, "normal:", users.filter(u => u.role === "user").length, "superadmin:", users.filter(u => u.role === "superadmin").length);
  console.log("Missing access rows (normal users):", missing.length);
  for (const row of missing) console.log(" -", row.id, row.email, row.full_name);

  if (mode === "preview") {
    console.log("Preview only. No user access rows changed. Re-run with 'apply' to grant a 7-day transition to the missing accounts listed above.");
    process.exit(0);
  }

  if (missing.length) {
    const [nowRows] = await conn.query("SELECT UTC_TIMESTAMP(3) AS now");
    const now = nowRows[0].now;
    for (const row of missing) {
      const [r1] = await conn.query(
        `INSERT INTO user_access(user_id,access_type,access_start,access_expiry,last_extension_at,created_at)
         SELECT id,'GRANTED',?,DATE_ADD(?,INTERVAL 7 DAY),?,? FROM users WHERE id=? AND role='user'`,
        [now, now, now, now, row.id]
      );
      if (r1.affectedRows !== 1) throw new Error("User changed during migration: " + row.id);
      await conn.query(
        `INSERT INTO access_history(user_id,action_type,new_status,new_expiry,days_granted,reason,performed_at)
         SELECT user_id,'TRANSITION','ACTIVE',access_expiry,7,'Approved 7-day transition during access migration',? FROM user_access WHERE user_id=?`,
        [now, row.id]
      );
    }
    console.log("Provisioned 7-day transition access for", missing.length, "existing user(s) at", now, "UTC");
  } else {
    console.log("No missing user access rows");
  }

  const [tables] = await conn.query("SHOW TABLES");
  console.log("Tables:", tables.map(t => Object.values(t)[0]).join(", "));
} finally {
  await conn.end();
}
