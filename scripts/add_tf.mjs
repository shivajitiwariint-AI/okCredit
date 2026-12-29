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
      CREATE TABLE IF NOT EXISTS transaction_files (
        transaction_id CHAR(36) NOT NULL,
        mime VARCHAR(64) NOT NULL,
        content MEDIUMBLOB NOT NULL,
        PRIMARY KEY (transaction_id),
        FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE
      )
    `);
    console.log("Created transaction_files table");
  } catch (e) {
    console.log("Error:", e.message);
  }
  await c.end();
}

main().catch(e => console.error("Failed:", e.message));