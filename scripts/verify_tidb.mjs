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
  const [rows] = await c.query("SELECT COUNT(*) as cnt FROM parties WHERE name = ?", ["Cloud Test Party"]);
  console.log("Cloud Test Party in TiDB:", rows[0].cnt);
  const [superadmin] = await c.query("SELECT email, role FROM users WHERE role = 'superadmin'");
  console.log("Superadmins in TiDB:", JSON.stringify(superadmin));
  await c.end();
}

main().catch(e => console.error("Failed:", e.message));