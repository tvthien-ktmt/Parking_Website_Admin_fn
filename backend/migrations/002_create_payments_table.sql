-- Migration: Create payments table
-- Purpose: Store payment records for SePay bank transfer integration
-- Date: 2024

-- Create payments table
CREATE TABLE IF NOT EXISTS payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  
  session_id INT NOT NULL,
  payment_code VARCHAR(50) NOT NULL UNIQUE COMMENT 'Mã thanh toán duy nhất (PARKING123)',
  
  amount DECIMAL(12, 2) NOT NULL COMMENT 'Số tiền cần thanh toán',
  
  status ENUM('pending', 'paid', 'expired', 'failed') NOT NULL DEFAULT 'pending',
  payment_method ENUM('cash', 'bank_transfer', 'sepay') NOT NULL DEFAULT 'sepay',
  
  bank_code VARCHAR(20) NULL COMMENT 'Mã ngân hàng (MBBank, VietcomBank, ...)',
  account_number VARCHAR(50) NULL COMMENT 'Số tài khoản nhận tiền',
  transaction_id VARCHAR(100) NULL COMMENT 'Mã giao dịch từ ngân hàng',
  
  qr_code_url TEXT NULL COMMENT 'URL của QR code thanh toán',
  
  paid_at DATETIME NULL COMMENT 'Thời gian thanh toán thành công',
  expired_at DATETIME NULL COMMENT 'Thời gian hết hạn thanh toán',
  
  metadata JSON NULL COMMENT 'Thông tin bổ sung (webhook data, error logs)',
  
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  -- Foreign key
  FOREIGN KEY (session_id) REFERENCES parking_sessions(id) ON DELETE CASCADE,
  
  -- Indexes
  INDEX idx_payments_session_id (session_id),
  INDEX idx_payments_payment_code (payment_code),
  INDEX idx_payments_status (status),
  INDEX idx_payments_transaction_id (transaction_id),
  INDEX idx_payments_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Verify
SELECT COUNT(*) as total_payments FROM payments;

-- Example queries:
-- SELECT * FROM payments WHERE status = 'pending' AND expired_at < NOW();
-- SELECT p.*, ps.license_plate FROM payments p JOIN parking_sessions ps ON p.session_id = ps.id;
