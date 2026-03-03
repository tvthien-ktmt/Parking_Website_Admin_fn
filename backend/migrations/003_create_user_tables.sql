-- Bảng users (người dùng)
CREATE TABLE IF NOT EXISTS users (
  id INT PRIMARY KEY AUTO_INCREMENT,
  phone VARCHAR(15) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_phone (phone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bảng user_vehicles (xe của người dùng)
CREATE TABLE IF NOT EXISTS user_vehicles (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  license_plate VARCHAR(20) NOT NULL,
  vehicle_type ENUM('motorbike', 'car', 'truck') NOT NULL DEFAULT 'motorbike',
  is_default BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY unique_user_plate (user_id, license_plate),
  INDEX idx_license_plate (license_plate),
  INDEX idx_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bảng bookings (đặt chỗ trước)
CREATE TABLE IF NOT EXISTS bookings (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  vehicle_id INT NOT NULL,
  license_plate VARCHAR(20) NOT NULL,
  vehicle_type ENUM('motorbike', 'car', 'truck') NOT NULL DEFAULT 'motorbike',
  start_time DATETIME NOT NULL,
  end_time DATETIME NOT NULL,
  actual_start_time DATETIME,
  actual_end_time DATETIME,
  estimated_fee DECIMAL(10, 2) NOT NULL,
  actual_fee DECIMAL(10, 2),
  payment_method ENUM('online', 'counter') NOT NULL DEFAULT 'counter',
  payment_status ENUM('pending', 'paid', 'refunded') NOT NULL DEFAULT 'pending',
  transaction_id VARCHAR(100),
  status ENUM('pending', 'active', 'completed', 'cancelled', 'no_show') NOT NULL DEFAULT 'pending',
  paid_at DATETIME,
  cancelled_at DATETIME,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (vehicle_id) REFERENCES user_vehicles(id) ON DELETE CASCADE,
  INDEX idx_user_id (user_id),
  INDEX idx_license_plate (license_plate),
  INDEX idx_start_time (start_time),
  INDEX idx_status (status),
  INDEX idx_payment_status (payment_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bảng user_debt_payments (thanh toán nợ)
CREATE TABLE IF NOT EXISTS user_debt_payments (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  parking_session_id INT NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  payment_method ENUM('qr', 'transfer', 'cash') NOT NULL DEFAULT 'qr',
  transaction_id VARCHAR(100),
  status ENUM('pending', 'completed', 'failed') NOT NULL DEFAULT 'pending',
  paid_at DATETIME,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (parking_session_id) REFERENCES parking_sessions(id) ON DELETE CASCADE,
  INDEX idx_user_id (user_id),
  INDEX idx_session_id (parking_session_id),
  INDEX idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
