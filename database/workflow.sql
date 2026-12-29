-- Applied by scripts/workflow.mjs after backup. One ALTER per new column.
ALTER TABLE users ADD COLUMN ledger_version BIGINT UNSIGNED NOT NULL DEFAULT 0;
ALTER TABLE transactions ADD COLUMN payment_mode VARCHAR(20) NULL;
ALTER TABLE transactions ADD COLUMN reference_no VARCHAR(100) NOT NULL DEFAULT '';
ALTER TABLE transactions ADD COLUMN recorded_at DATETIME(6) NULL;
ALTER TABLE transactions ADD COLUMN counterparty_id CHAR(36) NULL;
ALTER TABLE transactions ADD COLUMN counterparty_name VARCHAR(100) NULL;
ALTER TABLE transactions ADD COLUMN counterparty_mobile VARCHAR(40) NULL;
ALTER TABLE transactions ADD COLUMN payment_purpose VARCHAR(100) NULL;
ALTER TABLE transactions ADD COLUMN property_project VARCHAR(150) NULL;
CREATE TABLE IF NOT EXISTS contacts (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  name VARCHAR(100) NOT NULL,
  kind ENUM('Individual','Company') NOT NULL DEFAULT 'Individual',
  mobile VARCHAR(40) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uq_contacts_user_name_kind (user_id, name, kind),
  INDEX idx_contacts_user_mobile (user_id, mobile)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS transaction_files (
 transaction_id CHAR(36) PRIMARY KEY,
 mime VARCHAR(64) NOT NULL,
 content MEDIUMBLOB NOT NULL,
 FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS transaction_audit (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 user_id CHAR(36) NOT NULL,
 party_id CHAR(36) NOT NULL,
 transaction_id CHAR(36) NOT NULL,
 action VARCHAR(24) NOT NULL,
 before_json LONGTEXT NULL,
 after_json LONGTEXT NULL,
 changed_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 INDEX history_by_owner (user_id,transaction_id,id)
) ENGINE=InnoDB;
