const express = require("express");
const mysql = require("mysql2");
const cors = require("cors");
const app = express();

// CORS cho phép frontend gọi API
app.use(cors());
app.use(express.json());

// Kết nối MySQL
const db = mysql.createConnection({
  host: "localhost",
  user: "root",
  password: "Huy18092004123@",
  database: "parking_system",
});

// Kiểm tra kết nối
db.connect((err) => {
  if (err) {
    console.log("Lỗi kết nối MySQL:", err.message);
    console.log(" Kiểm tra:");
    console.log("   1. MySQL có đang chạy?");
    console.log("   2. Mật khẩu đúng không?");
    console.log("   3. Database 'parking_system' có tồn tại?");
    return;
  }
  console.log(" Đã kết nối MySQL thành công");

  // Tạo bảng nếu chưa có
  createTable();
});

// Tạo bảng đơn giản
function createTable() {
  const sql = `
    CREATE TABLE IF NOT EXISTS parking_sessions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      license_plate VARCHAR(20) NOT NULL,
      vehicle_type VARCHAR(20) DEFAULT 'car',
      time_in TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      status VARCHAR(20) DEFAULT 'IN_PARKING'
    )
  `;

  db.query(sql, (err) => {
    if (err) {
      console.log(" Lỗi tạo bảng:", err.message);
    } else {
      console.log(" Bảng parking_sessions sẵn sàng");
    }
  });
}

// ========== API ==========

// 1. Kiểm tra server
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Server quản lý bãi đỗ xe",
    time: new Date(),
    endpoints: [
      "GET /api/parking - Xem tất cả xe",
      "POST /api/parking - Thêm xe vào bãi",
      "GET /api/test - Test server",
    ],
  });
});

// 2. Test server
app.get("/api/test", (req, res) => {
  res.json({
    success: true,
    message: " API đang hoạt động",
    timestamp: new Date(),
  });
});

// 3. Thêm xe vào bãi
app.post("/api/parking", (req, res) => {
  console.log(" Nhận request thêm xe:", req.body);

  const { license_plate, vehicle_type } = req.body;

  if (!license_plate || license_plate.trim() === "") {
    return res.status(400).json({
      success: false,
      message: "Vui lòng nhập biển số xe",
    });
  }

  const sql = `INSERT INTO parking_sessions (license_plate, vehicle_type) VALUES (?, ?)`;

  db.query(
    sql,
    [license_plate.trim(), vehicle_type || "car"],
    (err, result) => {
      if (err) {
        console.error(" Lỗi SQL:", err.message);
        return res.status(500).json({
          success: false,
          message: "Lỗi database",
          error: err.message,
        });
      }

      console.log(" Đã thêm xe:", license_plate);

      // Trả về thông tin xe vừa thêm
      db.query(
        "SELECT * FROM parking_sessions WHERE id = ?",
        [result.insertId],
        (err, rows) => {
          res.json({
            success: true,
            message: "Đã thêm xe thành công",
            data: rows[0],
          });
        },
      );
    },
  );
});

// 4. Xem tất cả xe
app.get("/api/parking", (req, res) => {
  db.query(
    "SELECT * FROM parking_sessions ORDER BY time_in DESC",
    (err, results) => {
      if (err) {
        console.error(" Lỗi lấy dữ liệu:", err.message);
        return res.status(500).json({
          success: false,
          message: "Lỗi lấy dữ liệu",
        });
      }

      res.json({
        success: true,
        count: results.length,
        data: results,
      });
    },
  );
});

// 5. Xóa tất cả dữ liệu (cho test)
app.get("/api/clear", (req, res) => {
  db.query("DELETE FROM parking_sessions", (err) => {
    if (err) {
      return res.status(500).json({
        success: false,
        message: "Lỗi xóa dữ liệu",
      });
    }

    res.json({
      success: true,
      message: "Đã xóa tất cả dữ liệu",
    });
  });
});

// 6. Thêm dữ liệu mẫu
app.get("/api/seed", (req, res) => {
  const sampleData = [
    ["51A-12345", "car"],
    ["30B-67890", "motorcycle"],
    ["29C-54321", "car"],
  ];

  sampleData.forEach((car, index) => {
    db.query(
      "INSERT INTO parking_sessions (license_plate, vehicle_type) VALUES (?, ?)",
      car,
    );
  });

  res.json({
    success: true,
    message: "Đã thêm 3 xe mẫu",
  });
});

// Khởi động server
const PORT = 3000;
app.listen(PORT, () => {
  console.log("=".repeat(60));
  console.log(" SERVER CHẠY THÀNH CÔNG");
  console.log("=".repeat(60));
  console.log(` Server: http://localhost:${PORT}`);
  console.log(` Test:    http://localhost:${PORT}/api/test`);
  console.log(` API:     http://localhost:${PORT}/api/parking`);
  console.log("");
  console.log(" Test nhanh bằng curl:");
  console.log("   curl http://localhost:3000/api/test");
  console.log(
    '   curl -X POST http://localhost:3000/api/parking -H "Content-Type: application/json" -d "{\\"license_plate\\":\\"51A-88888\\"}"',
  );
  console.log("=".repeat(60));
});
