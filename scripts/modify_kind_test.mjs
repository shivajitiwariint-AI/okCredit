import mysql from "mysql2/promise";

async function main() {
  const c = await mysql.createConnection({host:"127.0.0.1",port:3306,user:"root",password:"",database:"ok_credit_v1_test"});
  try { await c.query("ALTER TABLE parties MODIFY COLUMN kind VARCHAR(30) NOT NULL DEFAULT 'Customer'"); console.log("Modified kind column in test DB"); } catch(e) { console.log("Error:", e.message); }
  await c.end();
}

main().catch(e => console.error("Failed:", e.message));