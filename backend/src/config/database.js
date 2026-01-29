const { Sequelize } = require("sequelize");
require("dotenv").config();

console.log(" Kết nối SQL Server...");

const sequelize = new Sequelize(
  process.env.DB_NAME || "parking_system",
  process.env.DB_USER || "sa",
  process.env.DB_PASSWORD || "",
  {
    host: process.env.DB_HOST || "localhost",
    port: process.env.DB_PORT || 1433,
    dialect: "mssql",
    dialectOptions: {
      options: {
        encrypt: false, // Tắt encryption nếu dùng local
        trustServerCertificate: true,
      },
    },
    logging: console.log,
    pool: {
      max: 5,
      min: 0,
      acquire: 30000,
      idle: 10000,
    },
  },
);

// Test connection
const testConnection = async () => {
  try {
    await sequelize.authenticate();
    console.log("Đã kết nối thành công đến SQL Server");

    // Kiểm tra database
    const [results] = await sequelize.query(
      "SELECT name FROM sys.databases WHERE name = 'parking_system'",
    );
    if (results.length === 0) {
      console.log(" Tạo database parking_system...");
      await sequelize.query("CREATE DATABASE parking_system");
      console.log(" Đã tạo database");
    }
  } catch (error) {
    console.error(" Lỗi kết nối SQL Server:", error.message);
    console.log("\n Kiểm tra:");
    console.log("   1. SQL Server có đang chạy?");
    console.log("   2. Mở SQL Server Configuration Manager");
    console.log("   3. Bật TCP/IP trong SQL Server Network Configuration");
    console.log("   4. Khởi động lại SQL Server service");
  }
};

module.exports = { sequelize, testConnection };
