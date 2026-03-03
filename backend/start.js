require("dotenv").config();
const http = require("http");
const { Server } = require("socket.io");
const { sequelize, testConnection, pool } = require("./src/config/database");
const app = require("./src/app");
const bcrypt = require("bcrypt");

// Import models để đăng ký
const ParkingSession = require("./src/models/ParkingSession.model");
const Payment = require("./src/models/Payment");

// Khai báo associations giữa Payment và ParkingSession
Payment.belongsTo(ParkingSession, { foreignKey: "session_id", as: "session" });
ParkingSession.hasMany(Payment, { foreignKey: "session_id", as: "payments" });

// Tự động khởi tạo bảng admins và tài khoản admin mặc định
const initAdminTable = async () => {
  try {
    await pool.execute(`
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

    const [rows] = await pool.execute(
      "SELECT id FROM admins WHERE username = ?",
      ["admin"],
    );
    if (rows.length === 0) {
      const hashedPassword = await bcrypt.hash("admin123", 10);
      await pool.execute(
        "INSERT INTO admins (username, password, full_name, email) VALUES (?, ?, ?, ?)",
        ["admin", hashedPassword, "Administrator", "admin@parking.com"],
      );
      console.log("✅ Tạo tài khoản admin mặc định: admin / admin123");
    } else {
      console.log("✅ Bảng admins sẵn sàng");
    }
  } catch (err) {
    console.error("❌ Lỗi khởi tạo bảng admins:", err.message);
  }
};

// Tạo HTTP server
const server = http.createServer(app);

// Cấu hình Socket.IO
const io = new Server(server, {
  cors: {
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    methods: ["GET", "POST"],
    credentials: true,
  },
  transports: ["websocket", "polling"],
});

// Xử lý kết nối Socket.IO
io.on("connection", (socket) => {
  console.log("🔌 Client connected:", socket.id);

  // Xử lý authentication
  const token = socket.handshake.auth.token;
  if (token) {
    console.log("📝 Client authenticated with token");
  }

  // Sự kiện session tạo mới
  socket.on("session:created", (data) => {
    console.log("📦 Session created:", data);
    io.emit("session:created", data);
  });

  // Sự kiện session cập nhật
  socket.on("session:updated", (data) => {
    console.log("📝 Session updated:", data);
    io.emit("session:updated", data);
  });

  // Sự kiện session xóa
  socket.on("session:deleted", (data) => {
    console.log("🗑️ Session deleted:", data);
    io.emit("session:deleted", data);
  });

  // Sự kiện thanh toán
  socket.on("payment:received", (data) => {
    console.log("💰 Payment received:", data);
    io.emit("payment:received", data);
  });

  // Sự kiện thêm nợ
  socket.on("debt:added", (data) => {
    console.log("📋 Debt added:", data);
    io.emit("debt:added", data);
  });

  // Xử lý ngắt kết nối
  socket.on("disconnect", (reason) => {
    console.log("❌ Client disconnected:", socket.id, "Reason:", reason);
  });

  // Xử lý lỗi
  socket.on("error", (error) => {
    console.error("⚠️ Socket error:", error);
  });
});

// Export io để sử dụng ở các file khác
app.set("io", io);

const startServer = async () => {
  try {
    // Test kết nối database
    await testConnection();

    // Sync models với database
    await sequelize.sync({ alter: false, force: false });
    console.log("✅ Database models synced");

    // Tạo bảng admins và tài khoản mặc định nếu chưa có
    await initAdminTable();

    // Khởi động server với Socket.IO
    const PORT = process.env.PORT || 5000;
    server.listen(PORT, () => {
      console.log("🚀 Backend Server:");
      console.log(`   URL: http://localhost:${PORT}`);
      console.log(`   API: http://localhost:${PORT}/api`);
      console.log(`   WebSocket: ws://localhost:${PORT}`);
      console.log(`   Health: http://localhost:${PORT}/api/health`);
    });
  } catch (error) {
    console.error("❌ Lỗi khởi động:", error.message);
    process.exit(1);
  }
};

// Khởi chạy
startServer();

// Export io để module khác có thể emit events
module.exports = { io };
