import mysql from "mysql2/promise";

async function main() {
  // Local MySQL
  const c1 = await mysql.createConnection({host:"127.0.0.1",port:3306,user:"root",password:"",database:"ok_credit_v1"});
  try { await c1.query("ALTER TABLE parties MODIFY COLUMN kind VARCHAR(30) NOT NULL DEFAULT 'Customer'"); console.log("Local: modified kind column"); } catch(e) { console.log("Local error:", e.message); }
  await c1.end();

  // TiDB Cloud
  const c2 = await mysql.createConnection({host:"gateway01.ap-southeast-1.prod.aws.tidbcloud.com",port:4000,user:"4Bde29HDUQeP3nY.okcredit_app",password:"4uh8u31wrC7xRiz9UwKZe7CtxSMk88jy",database:"okcredit",ssl:{rejectUnauthorized:true}});
  try { await c2.query("ALTER TABLE parties MODIFY COLUMN kind VARCHAR(30) NOT NULL DEFAULT 'Customer'"); console.log("TiDB: modified kind column"); } catch(e) { console.log("TiDB error:", e.message); }
  await c2.end();
}

main().catch(e => console.error("Failed:", e.message));