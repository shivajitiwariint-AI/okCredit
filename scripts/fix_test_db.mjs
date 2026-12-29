import mysql from "mysql2/promise";

async function main() {
  const c = await mysql.createConnection({host:"127.0.0.1",port:3306,user:"root",password:"",database:"ok_credit_v1_test"});
  try {
    const [cols] = await c.query("SHOW COLUMNS FROM users LIKE 'ledger_version'");
    if (cols.length === 0) {
      await c.query("ALTER TABLE users ADD COLUMN ledger_version INT NOT NULL DEFAULT 0 AFTER updated_at");
      console.log("Added ledger_version column to test DB");
    } else {
      console.log("ledger_version column already exists in test DB");
    }
  } catch(e) { console.log("Error:", e.message); }
  
  // Check transaction_audit table
  try {
    const [tables] = await c.query("SHOW TABLES LIKE 'transaction_audit'");
    if (tables.length === 0) {
      await c.query(`CREATE TABLE IF NOT EXISTS transaction_audit (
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
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
      console.log("Created transaction_audit table in test DB");
    } else {
      console.log("transaction_audit table already exists in test DB");
    }
  } catch(e) { console.log("Error:", e.message); }

  // Check transaction_files table
  try {
    const [tables] = await c.query("SHOW TABLES LIKE 'transaction_files'");
    if (tables.length === 0) {
      await c.query(`CREATE TABLE IF NOT EXISTS transaction_files (
        transaction_id CHAR(36) NOT NULL,
        mime VARCHAR(64) NOT NULL,
        content MEDIUMBLOB NOT NULL,
        PRIMARY KEY (transaction_id),
        FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
      console.log("Created transaction_files table in test DB");
    } else {
      console.log("transaction_files table already exists in test DB");
    }
  } catch(e) { console.log("Error:", e.message); }

  // Check recorded_at column in transactions
  try {
    const [cols] = await c.query("SHOW COLUMNS FROM transactions LIKE 'recorded_at'");
    if (cols.length === 0) {
      await c.query("ALTER TABLE transactions ADD COLUMN recorded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP");
      console.log("Added recorded_at column to test DB");
    }
  } catch(e) { console.log("Error:", e.message); }

  // Check payment_mode column in transactions
  try {
    const [cols] = await c.query("SHOW COLUMNS FROM transactions LIKE 'payment_mode'");
    if (cols.length === 0) {
      await c.query("ALTER TABLE transactions ADD COLUMN payment_mode VARCHAR(20) NULL");
      console.log("Added payment_mode column to test DB");
    }
  } catch(e) { console.log("Error:", e.message); }

  // Check reference_no column in transactions
  try {
    const [cols] = await c.query("SHOW COLUMNS FROM transactions LIKE 'reference_no'");
    if (cols.length === 0) {
      await c.query("ALTER TABLE transactions ADD COLUMN reference_no VARCHAR(100) NULL");
      console.log("Added reference_no column to test DB");
    }
  } catch(e) { console.log("Error:", e.message); }

  await c.end();
}

main().catch(e => console.error("Failed:", e.message));