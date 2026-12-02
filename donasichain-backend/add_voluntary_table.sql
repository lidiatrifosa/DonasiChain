USE donasichain;

CREATE TABLE IF NOT EXISTS voluntary_donations (
  id                       INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id                  INT UNSIGNED NOT NULL,
  order_id                 VARCHAR(100) NOT NULL UNIQUE,
  amount                   BIGINT UNSIGNED NOT NULL,
  payment_status           ENUM('pending', 'success', 'failed', 'expired') NOT NULL DEFAULT 'pending',
  payment_method           VARCHAR(50) NULL,
  midtrans_transaction_id  VARCHAR(100) NULL,
  snap_token               VARCHAR(255) NULL,
  message                  VARCHAR(300) NULL,
  created_at               TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at               TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_voluntary_user_id ON voluntary_donations(user_id);
CREATE INDEX IF NOT EXISTS idx_voluntary_order_id ON voluntary_donations(order_id);
CREATE INDEX IF NOT EXISTS idx_voluntary_payment_status ON voluntary_donations(payment_status);
