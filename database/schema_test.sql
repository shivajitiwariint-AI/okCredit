CREATE DATABASE IF NOT EXISTS ok_credit_v1_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE ok_credit_v1_test;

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
  kind ENUM('Customer','Supplier') NOT NULL,
  phone VARCHAR(40) NOT NULL DEFAULT '',
  due DATE NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_parties_user (user_id),
  INDEX idx_parties_user_date (user_id, name)
) ENGINE=InnoDB;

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
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (party_id) REFERENCES parties(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_transactions_party_date (party_id, date, id),
  INDEX idx_transactions_user (user_id),
  INDEX idx_transactions_counterparty (user_id, counterparty_id, date),
  INDEX idx_transactions_purpose (user_id, payment_purpose)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS ledger_revision (id INT PRIMARY KEY, version INT NOT NULL);
INSERT IGNORE INTO ledger_revision VALUES (1,0);
