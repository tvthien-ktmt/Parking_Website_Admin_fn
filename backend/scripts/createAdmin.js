/**
 * Script tạo tài khoản admin mặc định
 * Chạy: node scripts/createAdmin.js
 */
require("dotenv").config();
const bcrypt = require("bcrypt");
const mysql = require("mysql2/promise");

const DEFAULT_ADMIN = {
  username: "admin",
  password: "admin123",
  fullName: "Administrator",
  email: "admin@parking.com",
};

async function createAdmin() {
  let connection;
  try {
    connection = await mysql.createConnection({
      host: process.env.DB_HOST || "localhost",
      port: process.env.DB_PORT || 3306,
      user: process.env.DB_USER || "root",
      password: process.env.DB_PASSWORD || "",
      database: process.env.DB_NAME || "parking_system",
    });

    console.log("Kết nối database thành công");

    // Tạo bảng admins nếu chưa có
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS admins (
        id INT PRIMARY KEY AUTO_INCREMENT,
        username VARCHAR(50) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        full_name VARCHAR(100) NOT NULL,
        email VARCHAR(100),
        role VARCHAR(20) DEFAULT 'admin',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_username (username)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log("Bảng admins đã sẵn sàng");

    // Kiểm tra admin đã tồn tại chưa
    const [existing] = await connection.execute(
      "SELECT id FROM admins WHERE username = ?",
      [DEFAULT_ADMIN.username],
    );

    if (existing.length > 0) {
      console.log(
        `Admin '${DEFAULT_ADMIN.username}' đã tồn tại (id: ${existing[0].id})`,
      );
      console.log("Cập nhật mật khẩu...");

      const hashedPassword = await bcrypt.hash(DEFAULT_ADMIN.password, 10);
      await connection.execute(
        "UPDATE admins SET password = ?, full_name = ?, email = ? WHERE username = ?",
        [
          hashedPassword,
          DEFAULT_ADMIN.fullName,
          DEFAULT_ADMIN.email,
          DEFAULT_ADMIN.username,
        ],
      );
      console.log("Đã cập nhật admin thành công!");
    } else {
      const hashedPassword = await bcrypt.hash(DEFAULT_ADMIN.password, 10);
      const [result] = await connection.execute(
        "INSERT INTO admins (username, password, full_name, email) VALUES (?, ?, ?, ?)",
        [
          DEFAULT_ADMIN.username,
          hashedPassword,
          DEFAULT_ADMIN.fullName,
          DEFAULT_ADMIN.email,
        ],
      );
      console.log(`Đã tạo admin thành công (id: ${result.insertId})`);
    }

    console.log("\n--- Thông tin đăng nhập admin ---");
    console.log(`Username: ${DEFAULT_ADMIN.username}`);
    console.log(`Password: ${DEFAULT_ADMIN.password}`);
    console.log("--------------------------------\n");
  } catch (error) {
    console.error("Lỗi:", error.message);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
    }
    process.exit(0);
  }
}

createAdmin();
