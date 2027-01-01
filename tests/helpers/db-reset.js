// The regression suite never resets an existing database.
import mysql from "mysql2/promise";
import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
export async function sql(query, params = []) {
  const c = await mysql.createConnection({
    host: "127.0.0.1",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    port: Number(process.env.DB_PORT || 3306),
    database: "ok_credit_access_qa",
    dateStrings: true,
  });
  try {
    return (await c.execute(query, params))[0];
  } finally {
    await c.end();
  }
}
export async function balances(uid) {
  return sql(
    "SELECT p.name,COUNT(t.id) n, COALESCE(SUM(IF(t.type='Given',CAST(t.amount AS SIGNED),-CAST(t.amount AS SIGNED))),0) balance FROM parties p LEFT JOIN transactions t ON t.party_id=p.id AND t.user_id=p.user_id WHERE p.user_id=? GROUP BY p.id,p.name ORDER BY p.name",
    [uid],
  );
}
