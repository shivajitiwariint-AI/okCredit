import mysql from "mysql2/promise";

async function main() {
  const c = await mysql.createConnection({
    host: "127.0.0.1",
    port: 3306,
    user: "root",
    password: "",
    database: "ok_credit_v1",
  });
  try {
    const [cols] = await c.query("SHOW COLUMNS FROM transactions LIKE 'payment_mode'");
    console.log("payment_mode exists:", cols.length > 0);
    if (cols.length > 0) console.log(JSON.stringify(cols));
  } catch (e) {
    console.log("Error:", e.message);
  }
  await c.end();
}

main().catch(e => console.error("Failed:", e.message));