import mysql from "mysql2/promise";
import fs from "node:fs";

async function main() {
  const url = process.env.DATABASE_URL;
  const cfg = url ? {
    host: new URL(url).hostname,
    port: Number(new URL(url).port || 3306),
    user: decodeURIComponent(new URL(url).username),
    password: decodeURIComponent(new URL(url).password),
    database: new URL(url).pathname.replace(/^\//, ""),
    ssl: new URL(url).hostname.includes("tidbcloud") ? { rejectUnauthorized: true } : undefined,
    multipleStatements: true,
  } : {
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "ok_credit_v1",
    multipleStatements: true,
  };

  const c = await mysql.createConnection(cfg);
  try {
    const sql = fs.readFileSync("database/migration_realestate.sql", "utf8");
    await c.query(sql);
    console.log("Migration applied successfully");
  } catch (e) {
    console.error("Migration failed:", e.message);
    process.exit(1);
  }
  await c.end();
}

main().catch(e => { console.error("Failed:", e.message); process.exit(1); });