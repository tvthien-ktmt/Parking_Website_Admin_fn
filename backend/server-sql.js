const express = require("express");
const cors = require("cors");
const { sequelize, testConnection } = require("./src/config/database");
require("dotenv").config();

const app = express();
app.use(cors());
app.use(express.json());

// Test connection
testConnection();

// ========== API ĐƠN GIẢN ==========

// 1. Tạo bảng nếu chưa có
app.get("/setup", async (req, res) => {
  try {
    const sql = `
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='parking_sessions' AND xtype='U')
      CREATE TABLE parking_sessions (
        id INT IDENTITY(1,1) PRIMARY KEY,
        license_plate NVARCHAR(20) NOT NULL,
        vehicle_type NVARCHAR(20) DEFAULT 'car',
        time_in DATETIME DEFAULT GETDATE(),
        time_out DATETIME NULL,
        status NVARCHAR(20) DEFAULT 'IN_PARKING',
        payment_status NVARCHAR(20) DEFAULT 'pending',
        amount DECIMAL(12,2) DEFAULT 0,
        created_at DATETIME DEFAULT GETDATE()
      )
    `;

    await sequelize.query(sql);

    res.json({
      success: true,
      message: "Database đã sẵn sàng",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// 2. Xe vào bãi
app.post("/api/parking", async (req, res) => {
  try {
    const { license_plate, vehicle_type } = req.body;

    const sql = `
      INSERT INTO parking_sessions (license_plate, vehicle_type) 
      OUTPUT INSERTED.*
      VALUES (@license_plate, @vehicle_type)
    `;

    const [results] = await sequelize.query(sql, {
      replacements: {
        license_plate: license_plate.toUpperCase(),
        vehicle_type: vehicle_type || "car",
      },
    });

    console.log(" Xe vào:", license_plate);

    res.status(201).json({
      success: true,
      message: "Xe vào thành công",
      data: results[0],
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// 3. Xem tất cả xe
app.get("/api/parking", async (req, res) => {
  try {
    const sql = "SELECT * FROM parking_sessions ORDER BY time_in DESC";
    const [results] = await sequelize.query(sql);

    res.json({
      success: true,
      count: results.length,
      data: results,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// 4. Trang chủ
app.get("/", (req, res) => {
  res.json({
    message: " Parking System - SQL Server",
    version: "1.0.0",
    database: "Microsoft SQL Server",
    endpoints: {
      "GET /": "Thông tin API",
      "GET /setup": "Tạo bảng database",
      "POST /api/parking": "Xe vào bãi",
      "GET /api/parking": "Danh sách xe",
    },
  });
});

// Khởi động server
const PORT = 3000;
app.listen(PORT, () => {
  console.log("=".repeat(50));
  console.log(" PARKING SYSTEM - SQL SERVER");
  console.log("=".repeat(50));
  console.log(` Server: http://localhost:${PORT}`);
  console.log(" Đầu tiên, mở trình duyệt và truy cập:");
  console.log(`   http://localhost:${PORT}/setup`);
  console.log(" Sau đó test API:");
  console.log(`   http://localhost:${PORT}/api/parking`);
  console.log("=".repeat(50));
});
