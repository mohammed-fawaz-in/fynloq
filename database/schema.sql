-- Fynloq schema (MySQL 8 / TiDB compatible). Safe to re-run: uses IF NOT EXISTS.
-- All money columns are DECIMAL. Every private table has user_id with a FK + index.

CREATE TABLE IF NOT EXISTS users (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name             VARCHAR(80)  NOT NULL,
  email            VARCHAR(190) NOT NULL,
  password_hash    VARCHAR(100) NOT NULL,
  currency         CHAR(3)      NOT NULL DEFAULT 'INR',
  email_verified_at DATETIME    NULL,
  is_admin         TINYINT(1)   NOT NULL DEFAULT 0,   -- set ONLY with `npm run make-admin`, never through the API
  disabled_at      DATETIME     NULL,
  failed_attempts  INT UNSIGNED NOT NULL DEFAULT 0,
  locked_until     DATETIME     NULL,
  token_version    INT UNSIGNED NOT NULL DEFAULT 0,
  totp_secret_enc  VARCHAR(255) NULL,                 -- AES-256-GCM encrypted authenticator secret
  totp_enabled     TINYINT(1)   NOT NULL DEFAULT 0,
  totp_last_step   BIGINT       NULL,                 -- blocks re-use of the same 6-digit code
  backup_codes     TEXT         NULL,                 -- JSON array of SHA-256 hashes (one-time codes)
  last_login_at    DATETIME     NULL,
  created_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
);

-- One-time email links (verify email / reset password). Only the SHA-256 hash of the token is stored.
CREATE TABLE IF NOT EXISTS email_tokens (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id    BIGINT UNSIGNED NOT NULL,
  type       ENUM('verify','reset') NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at    DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_token_hash (token_hash),
  KEY idx_tok_user (user_id, type),
  CONSTRAINT fk_tok_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

-- Everything an admin does is recorded here.
CREATE TABLE IF NOT EXISTS admin_audit_log (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  admin_id       BIGINT UNSIGNED NULL,
  action         VARCHAR(40)  NOT NULL,
  target_user_id BIGINT UNSIGNED NULL,
  target_email   VARCHAR(190) NULL,
  ip             VARCHAR(64)  NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_audit_created (created_at),
  CONSTRAINT fk_audit_admin FOREIGN KEY (admin_id) REFERENCES users (id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS transactions (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id          BIGINT UNSIGNED NOT NULL,
  type             ENUM('income','expense') NOT NULL,
  category         VARCHAR(40)  NOT NULL,
  amount           DECIMAL(14,2) NOT NULL,
  description      VARCHAR(255) NOT NULL DEFAULT '',
  transaction_date DATE NOT NULL,
  payment_method   VARCHAR(30)  NOT NULL DEFAULT 'other',
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_tx_user_date (user_id, transaction_date),
  KEY idx_tx_user_cat (user_id, type, category),
  CONSTRAINT fk_tx_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT chk_tx_amount CHECK (amount > 0)
);

-- category 'overall' = total monthly budget
CREATE TABLE IF NOT EXISTS budgets (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id    BIGINT UNSIGNED NOT NULL,
  category   VARCHAR(40) NOT NULL,
  amount     DECIMAL(14,2) NOT NULL,
  month      TINYINT UNSIGNED NOT NULL,
  year       SMALLINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_budget (user_id, category, year, month),
  CONSTRAINT fk_budget_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT chk_budget_amount CHECK (amount > 0),
  CONSTRAINT chk_budget_month CHECK (month BETWEEN 1 AND 12)
);

CREATE TABLE IF NOT EXISTS ai_conversations (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id    BIGINT UNSIGNED NOT NULL,
  title      VARCHAR(120) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_conv_user (user_id, updated_at),
  CONSTRAINT fk_conv_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ai_messages (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  conversation_id BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  role            ENUM('user','assistant') NOT NULL,
  content         TEXT NOT NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_msg_conv (conversation_id, id),
  KEY idx_msg_user_day (user_id, role, created_at),
  KEY idx_msg_day (role, created_at),
  CONSTRAINT fk_msg_conv FOREIGN KEY (conversation_id) REFERENCES ai_conversations (id) ON DELETE CASCADE,
  CONSTRAINT fk_msg_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

-- Shared rate-limit counters (works across serverless instances).
CREATE TABLE IF NOT EXISTS rate_limits (
  rl_key       VARCHAR(190) NOT NULL,
  window_start BIGINT NOT NULL,
  hits         INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (rl_key)
);
