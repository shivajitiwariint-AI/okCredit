import mysql from "mysql2/promise";
import crypto from "node:crypto";
import { URL } from "node:url";
import fs from "node:fs";

async function main() {
  const adminUrl = process.env.TIDB_ADMIN_URL || process.env.DATABASE_URL;
  if (!adminUrl) {
    throw new Error("TIDB_ADMIN_URL or DATABASE_URL must be set to TiDB admin connection");
  }

  const adminU = new URL(adminUrl);
  const adminCfg = {
    host: adminU.hostname,
    port: Number(adminU.port || 4000),
    user: decodeURIComponent(adminU.username || ""),
    password: decodeURIComponent(adminU.password || ""),
    ssl: { rejectUnauthorized: true },
    multipleStatements: true,
  };

  const adminConn = await mysql.createConnection(adminCfg);

  try {
    // 1. Create okcredit database if not exists
    await adminConn.query("CREATE DATABASE IF NOT EXISTS okcredit CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    console.log("[1/4] Database 'okcredit' ensured");

    // 2. Create dedicated application user with strong random password
    const clusterPrefix = "4Bde29HDUQeP3nY.";
const appUser = clusterPrefix + "okcredit_app";
    const appPassword = crypto.randomBytes(24).toString("base64url");
    await adminConn.query(`CREATE USER IF NOT EXISTS '${appUser}'@'%' IDENTIFIED BY '${appPassword}'`);
    await adminConn.query(`ALTER USER '${appUser}'@'%' IDENTIFIED BY '${appPassword}'`);
    await adminConn.query(`GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, DROP, REFERENCES, INDEX, ALTER, LOCK TABLES, TRIGGER ON okcredit.* TO '${appUser}'@'%'`);
    await adminConn.query("FLUSH PRIVILEGES");
    console.log("[2/4] Dedicated application user created and granted on okcredit.*");

    // 3. Run schema against okcredit using app user
    const appConn = await mysql.createConnection({
      host: "gateway01.ap-southeast-1.prod.aws.tidbcloud.com",
      port: 4000,
      user: appUser,
      password: appPassword,
      database: "okcredit",
      ssl: { rejectUnauthorized: true },
      multipleStatements: true,
    });

    const schema = fs.readFileSync("database/schema_tidb.sql", "utf8");
    await appConn.query(schema);
    console.log("[3/4] TiDB schema applied to okcredit");

    // 4. Verify tables
    const [tables] = await appConn.query("SHOW TABLES");
    console.log("[4/4] Tables in okcredit:");
    for (const t of tables) {
      console.log("  -", Object.values(t)[0]);
    }

    // Output the app DATABASE_URL for Vercel Production
    const encodedPwd = encodeURIComponent(appPassword);
    console.log("\n=== APP DATABASE_URL for Vercel Production ===");
    console.log(`mysql://${appUser}:${encodedPwd}@gateway01.ap-southeast-1.prod.aws.tidbcloud.com:4000/okcredit?ssl={"rejectUnauthorized":true}`);
    console.log("\nApp password saved above. Set DATABASE_URL in Vercel Production only (never .env.local).");

    await appConn.end();
  } finally {
    await adminConn.end();
  }
}

main().catch((e) => {
  console.error("Migration failed:", e.message.replace(/:[^:@]+@/, ":***@"));
  process.exit(1);
});
