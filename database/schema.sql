CREATE DATABASE IF NOT EXISTS ok_credit_v1 CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE ok_credit_v1;

CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  business_name VARCHAR(100) NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  mobile VARCHAR(40) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  is_legacy TINYINT(1) NOT NULL DEFAULT 0,
  role ENUM('user','superadmin') NOT NULL DEFAULT 'user',
  email_verified TINYINT(1) NOT NULL DEFAULT 0,
  password_reset_token VARCHAR(255) NULL,
  password_reset_expires DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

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
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS parties (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  name VARCHAR(100) NOT NULL,
  kind VARCHAR(30) NOT NULL DEFAULT 'Customer',
  phone VARCHAR(40) NOT NULL DEFAULT '',
  alternate_mobile VARCHAR(40) NULL,
  email VARCHAR(255) NULL,
  company_name VARCHAR(100) NULL,
  address VARCHAR(500) NULL,
  city VARCHAR(100) NULL,
  state VARCHAR(100) NULL,
  pin_code VARCHAR(10) NULL,
  gst_number VARCHAR(20) NULL,
  notes VARCHAR(2000) NULL,
  party_type VARCHAR(30) NULL DEFAULT 'Customer',
  due DATE NULL,
  is_archived TINYINT(1) NOT NULL DEFAULT 0,
  opening_party_funds BIGINT UNSIGNED NOT NULL DEFAULT 0,
  opening_receivable BIGINT UNSIGNED NOT NULL DEFAULT 0,
  opening_payable BIGINT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_parties_user (user_id),
  INDEX idx_parties_user_date (user_id, name),
  INDEX idx_parties_type (user_id, kind)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS contacts (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  name VARCHAR(100) NOT NULL,
  kind ENUM('Individual','Company') NOT NULL DEFAULT 'Individual',
  mobile VARCHAR(40) NOT NULL DEFAULT '',
  alternate_mobile VARCHAR(40) NULL,
  email VARCHAR(255) NULL,
  company_name VARCHAR(100) NULL,
  address VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uq_contacts_user_name_kind (user_id, name, kind),
  INDEX idx_contacts_user_mobile (user_id, mobile)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS transactions (
  id CHAR(36) PRIMARY KEY,
  party_id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  type ENUM('Given','Received') NOT NULL,
  amount BIGINT UNSIGNED NOT NULL,
  date DATE NOT NULL,
  note VARCHAR(2000) NOT NULL DEFAULT '',
  counterparty_id CHAR(36) NULL,
  counterparty_name VARCHAR(100) NULL,
  counterparty_mobile VARCHAR(40) NULL,
  payment_purpose VARCHAR(100) NULL,
  property_project VARCHAR(150) NULL,
  payment_source VARCHAR(20) NULL,
  party_funds_used BIGINT UNSIGNED NOT NULL DEFAULT 0,
  own_funds_used BIGINT UNSIGNED NOT NULL DEFAULT 0,
  recovery_amount BIGINT UNSIGNED NOT NULL DEFAULT 0,
  allocation_type VARCHAR(30) NULL,
  is_opening TINYINT(1) NOT NULL DEFAULT 0,
  is_reversal TINYINT(1) NOT NULL DEFAULT 0,
  reversed_transaction_id CHAR(36) NULL,
  correction_reason VARCHAR(500) NULL,
  idempotency_key VARCHAR(64) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  cheque_number VARCHAR(30) NULL,
  cheque_bank VARCHAR(100) NULL,
  cheque_date DATE NULL,
  cheque_status ENUM('Pending','Cleared','Bounced','Cancelled') NULL DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (party_id) REFERENCES parties(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_transactions_party_date (party_id, date, id),
  INDEX idx_transactions_user (user_id),
  INDEX idx_transactions_counterparty (user_id, counterparty_id, date),
  INDEX idx_transactions_purpose (user_id, payment_purpose),
  INDEX idx_transactions_idempotency (user_id, idempotency_key),
  INDEX idx_transactions_cheque_status (user_id, cheque_status, cheque_date)
) ENGINE=InnoDB;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS transaction_files (
  transaction_id CHAR(36) NOT NULL,
  mime VARCHAR(64) NOT NULL,
  content MEDIUMBLOB NOT NULL,
  PRIMARY KEY (transaction_id),
  FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ledger_revision (id INT PRIMARY KEY, version INT NOT NULL);
INSERT IGNORE INTO ledger_revision VALUES (1,0);