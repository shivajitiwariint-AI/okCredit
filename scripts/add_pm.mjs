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
    await c.query("ALTER TABLE transactions ADD COLUMN payment_mode VARCHAR(20) NULL");
    console.log("Added payment_mode column to transactions table");
  } catch (e) {
    console.log("Error:", e.message);
  }
  await c.end();
}

main().catch(e => console.error("Failed:", e.message));