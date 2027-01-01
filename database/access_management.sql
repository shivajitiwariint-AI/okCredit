-- Access management migration (additive, backward-compatible)
CREATE TABLE IF NOT EXISTS user_access (
  user_id CHAR(36) PRIMARY KEY,
  trial_start DATETIME(3) NULL,
  trial_expiry DATETIME(3) NULL,
  access_start DATETIME(3) NULL,
  access_expiry DATETIME(3) NULL,
  access_type ENUM('TRIAL','GRANTED','NONE') NOT NULL DEFAULT 'TRIAL',
  revision BIGINT UNSIGNED NOT NULL DEFAULT 0,
  archived TINYINT(1) NOT NULL DEFAULT 0,
  suspended TINYINT(1) NOT NULL DEFAULT 0,
  last_extension_at DATETIME(3) NULL,
  last_extended_by CHAR(36) NULL,
  last_login_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (last_extended_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_user_access_expiry (access_expiry),
  INDEX idx_user_access_suspended (suspended)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS access_requests (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  pending_owner CHAR(36) NULL UNIQUE,
  requested_days INT NOT NULL,
  message VARCHAR(1000) NULL,
  status ENUM('PENDING','APPROVED','REJECTED','CANCELLED') NOT NULL DEFAULT 'PENDING',
  decided_by CHAR(36) NULL,
  decided_at DATETIME(3) NULL,
  granted_days INT NULL,
  rejection_reason VARCHAR(500) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (decided_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_access_requests_user (user_id),
  INDEX idx_access_requests_status (status),
  INDEX idx_access_requests_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS access_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id CHAR(36) NOT NULL,
  operation_id CHAR(36) NULL UNIQUE,
  action_type VARCHAR(40) NOT NULL,
  previous_status VARCHAR(20) NULL,
  new_status VARCHAR(20) NULL,
  previous_expiry DATETIME(3) NULL,
  new_expiry DATETIME(3) NULL,
  days_granted INT NULL,
  reason VARCHAR(500) NULL,
  internal_remarks VARCHAR(1000) NULL,
  performed_by CHAR(36) NULL,
  performed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  request_id CHAR(36) NULL,
  PRIMARY KEY (id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
  FOREIGN KEY (performed_by) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (request_id) REFERENCES access_requests(id) ON DELETE SET NULL,
  INDEX idx_access_history_user (user_id, performed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS access_settings (
  id INT PRIMARY KEY DEFAULT 1,
  free_trial_enabled TINYINT(1) NOT NULL DEFAULT 1,
  default_trial_days INT NOT NULL DEFAULT 7,
  access_requests_enabled TINYINT(1) NOT NULL DEFAULT 1,
  available_durations VARCHAR(255) NOT NULL DEFAULT '7,15,30,60,90,180,365',
  reminder_days VARCHAR(255) NOT NULL DEFAULT '7,3,1',
  support_email VARCHAR(255) NULL,
  support_mobile VARCHAR(40) NULL,
  support_whatsapp VARCHAR(40) NULL,
  expired_message VARCHAR(1000) NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO access_settings (id) VALUES (1);
