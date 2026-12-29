import mysql from "mysql2/promise";

async function main() {
  const c = await mysql.createConnection({
    host: "gateway01.ap-southeast-1.prod.aws.tidbcloud.com",
    port: 4000,
    user: "4Bde29HDUQeP3nY.okcredit_app",
    password: "4uh8u31wrC7xRiz9UwKZe7CtxSMk88jy",
    database: "okcredit",
    ssl: { rejectUnauthorized: true },
  });
  try {
    await c.query("ALTER TABLE users ADD COLUMN ledger_version INT NOT NULL DEFAULT 0 AFTER updated_at");
    console.log("Added ledger_version column to users table");
    const [ver] = await c.query("SELECT id, ledger_version FROM users LIMIT 5");
    console.log("Sample users:", JSON.stringify(ver));
  } catch (e) {
    console.log("Error:", e.message);
  }
  await c.end();
}

main().catch(e => console.error("Failed:", e.message));