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
    const [cols] = await c.query("SHOW CREATE TABLE transaction_files");
    console.log(JSON.stringify(cols[0], null, 2));
  } catch (e) {
    console.log("Error:", e.message);
  }
  await c.end();
}

main().catch(e => console.error("Failed:", e.message));