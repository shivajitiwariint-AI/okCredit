import mysql from "mysql2/promise";
import fs from "node:fs";

const url = process.env.DATABASE_URL || process.env.TIDB_ADMIN_URL;
if (!url) throw new Error("DATABASE_URL or TIDB_ADMIN_URL must be set");

const u = new URL(url);
const conn = await mysql.createConnection({
  host: u.hostname,
  port: Number(u.port || 4000),
  user: decodeURIComponent(u.username || ""),
  password: decodeURIComponent(u.password || ""),
  database: (u.pathname || "/okcredit").replace(/^\//, "") || "okcredit",
  ssl: { rejectUnauthorized: true },
  multipleStatements: true,
});

try {
  for (const file of ["database/access_management.sql", "database/push_subscriptions.sql"]) {
    const sql = fs.readFileSync(file, "utf8");
    await conn.query(sql);
    console.log("Applied", file);
  }

  // Ensure every normal user has an access row (idempotent)
  const [missing] = await conn.query(`
    SELECT u.id FROM users u
    LEFT JOIN user_access a ON a.user_id = u.id
    WHERE u.role = 'user' AND a.user_id IS NULL
  `);
  if (missing.length) {
    const [nowRows] = await conn.query("SELECT UTC_TIMESTAMP(3) AS now");
    const now = nowRows[0].now;
    for (const row of missing) {
      await conn.query(
        `INSERT INTO user_access(user_id,access_type,access_start,access_expiry,last_extension_at,created_at)
         VALUES (?,'GRANTED',?,DATE_ADD(?,INTERVAL 7 DAY),?,?)`,
        [row.id, now, now, now, now]
      );
      await conn.query(
        `INSERT INTO access_history(user_id,action_type,new_status,new_expiry,days_granted,reason,performed_at)
         VALUES (?,'TRANSITION','ACTIVE',DATE_ADD(?,INTERVAL 7 DAY),7,'Provisioned during access migration',?)`,
        [row.id, now, now]
      );
    }
    console.log("Provisioned access rows for", missing.length, "existing user(s)");
  } else {
    console.log("No missing user access rows");
  }

  const [tables] = await conn.query("SHOW TABLES");
  console.log("Tables:", tables.map(t => Object.values(t)[0]).join(", "));
} finally {
  await conn.end();
}
