import { createHmac } from 'node:crypto';
import { randomBytes } from 'node:crypto';
import mysql from 'mysql2/promise';
import bcrypt from 'bcrypt';

const SALT_ROUNDS = 10;

async function main() {
  const dbName = process.env.DB_NAME || 'ok_credit_v1';
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: dbName,
    multipleStatements: true
  });

  try {
    console.log('=== OK Credit V1 Multi-User Migration ===');
    console.log('Database:', dbName);

    // Check if migration already done
    const [tables] = await connection.query("SHOW TABLES LIKE 'users'");
    if (tables.length > 0) {
      const [cols] = await connection.query("SHOW COLUMNS FROM parties LIKE 'user_id'");
      if (cols.length > 0) {
        console.log('Migration already applied. Exiting.');
        await connection.end();
        return;
      }
    }

    // 1. Create users table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS users (
        id CHAR(36) PRIMARY KEY,
        full_name VARCHAR(100) NOT NULL,
        business_name VARCHAR(100) NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        mobile VARCHAR(40) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        is_legacy TINYINT(1) NOT NULL DEFAULT 0,
        email_verified TINYINT(1) NOT NULL DEFAULT 0,
        password_reset_token VARCHAR(255) NULL,
        password_reset_expires DATETIME NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB
    `);
    console.log('[1/6] users table created');

    // 2. Create sessions table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS sessions (
        id CHAR(36) PRIMARY KEY,
        user_id CHAR(36) NOT NULL,
        token_hash VARCHAR(255) NOT NULL,
        expires_at DATETIME NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        INDEX idx_sessions_user (user_id),
        INDEX idx_sessions_token (token_hash),
        INDEX idx_sessions_expires (expires_at)
      ) ENGINE=InnoDB
    `);
    console.log('[2/6] sessions table created');

    // 3. Add user_id to parties
    await connection.query(`ALTER TABLE parties ADD COLUMN user_id CHAR(36) NOT NULL AFTER id`);
    await connection.query(`ALTER TABLE parties ADD INDEX idx_parties_user (user_id)`);
    await connection.query(`ALTER TABLE parties ADD INDEX idx_parties_user_date (user_id, name)`);
    console.log('[3/6] parties.user_id added');

    // 4. Add user_id to transactions
    await connection.query(`ALTER TABLE transactions ADD COLUMN user_id CHAR(36) NOT NULL AFTER party_id`);
    await connection.query(`ALTER TABLE transactions ADD INDEX idx_transactions_user (user_id)`);
    console.log('[4/6] transactions.user_id added');

    // 5. Create legacy user and assign all existing records
    const legacyId = randomBytes(16).toString('hex');
    const legacyPassword = process.env.LEGACY_PASSWORD || 'Legacy123456!';
    const passwordHash = await bcrypt.hash(legacyPassword, SALT_ROUNDS);

    await connection.query(
      `INSERT INTO users (id, full_name, business_name, email, mobile, password_hash, is_legacy, email_verified)
       VALUES (?, 'Legacy Owner', NULL, 'legacy@okcredit.local', '0000000000', ?, 1, 1)`,
      [legacyId, passwordHash]
    );
    console.log('[5/6] Legacy user created');

    await connection.query(`UPDATE parties SET user_id = ?`, [legacyId]);
    await connection.query(`UPDATE transactions SET user_id = ?`, [legacyId]);
    console.log('[5/6] Existing records assigned to legacy user');

    // 6. Add foreign keys
    try {
      await connection.query(`ALTER TABLE parties ADD CONSTRAINT fk_parties_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`);
    } catch (e) {
      if (e.code !== 'ER_CANNOT_ADD_FOREIGN') throw e;
    }
    try {
      await connection.query(`ALTER TABLE transactions ADD CONSTRAINT fk_transactions_party FOREIGN KEY (party_id) REFERENCES parties(id) ON DELETE CASCADE`);
    } catch (e) {
      if (e.code !== 'ER_CANNOT_ADD_FOREIGN') throw e;
    }
    try {
      await connection.query(`ALTER TABLE transactions ADD CONSTRAINT fk_transactions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`);
    } catch (e) {
      if (e.code !== 'ER_CANNOT_ADD_FOREIGN') throw e;
    }
    console.log('[6/6] Foreign keys added');

    console.log('');
    console.log('=== Migration Complete ===');
    console.log('Legacy user email: legacy@okcredit.local');
    console.log('Legacy user password:', legacyPassword);
    console.log('Save these credentials securely.');
    console.log('');
    console.log('Add to .env.local:');
    console.log('  LEGACY_PASSWORD=' + legacyPassword);
    console.log('');
    console.log('Users can now register at /register and log in at /login.');
    console.log('The legacy user can log in with the credentials above to access existing data.');

  } finally {
    await connection.end();
  }
}

main().catch(e => {
  console.error('Migration failed:', e.message);
  process.exit(1);
});
