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
    await c.query(`
      CREATE TABLE IF NOT EXISTS transaction_audit (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        user_id CHAR(36) NOT NULL,
        party_id CHAR(36) NOT NULL,
        transaction_id CHAR(36) NOT NULL,
        action VARCHAR(24) NOT NULL,
        before_json LONGTEXT DEFAULT NULL,
        after_json LONGTEXT DEFAULT NULL,
        changed_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (id),
        KEY history_by_owner (user_id, transaction_id, id)
      )
    `);
    console.log("Created transaction_audit table in TiDB");
  } catch (e) {
    console.log("Error:", e.message);
  }
  await c.end();
}

main().catch(e => console.error("Failed:", e.message));