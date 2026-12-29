import mysql from "mysql2/promise";

async function main() {
  const c = await mysql.createConnection({host:"127.0.0.1",port:3306,user:"root",password:"",database:"ok_credit_v1_test"});
  const [cols] = await c.query("SHOW COLUMNS FROM transactions");
  console.log("Transactions columns:", cols.map(c => c.Field).join(", "));
  await c.end();
}

main().catch(e => console.error("Failed:", e.message));