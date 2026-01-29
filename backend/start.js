require("dotenv").config();
const { sequelize, testConnection } = require("./src/config/database");
const app = require("./src/app");

// Import models để đăng ký
require("./src/models/ParkingSession.model");

const startServer = async () => {
  try {
    // Test kết nối database
    await testConnection();

    // Sync models với database
    await sequelize.sync({ alter: false, force: false });
    console.log("✅ Database models synced");

    // Khởi động server
    const PORT = process.env.PORT || 5000;
    app.listen(PORT, () => {
      console.log("🚀 Backend Server:");
      console.log(`   URL: http://localhost:${PORT}`);
      console.log(`   API: http://localhost:${PORT}/api`);
      console.log(`   Health: http://localhost:${PORT}/api/health`);
    });
  } catch (error) {
    console.error("❌ Lỗi khởi động:", error.message);
    process.exit(1);
  }
};

// Khởi chạy
startServer();
