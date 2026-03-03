const { Sequelize } = require("sequelize");
const mysql = require("mysql2/promise");
require("dotenv").config();

console.log(" Kết nối MySQL...");

const sequelize = new Sequelize(
  process.env.DB_NAME || "parking_system",
  process.env.DB_USER || "root",
  process.env.DB_PASSWORD || "",
  {
    host: process.env.DB_HOST || "localhost",
    port: process.env.DB_PORT || 3306,
    dialect: "mysql",
    logging: false,
    pool: {
      max: 5,
      min: 0,
      acquire: 30000,
      idle: 10000,
    },
  },
);

// Raw MySQL2 pool for models using raw SQL queries
const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "parking_system",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

// Test connection
const testConnection = async () => {
  try {
    await sequelize.authenticate();
    console.log("[SUCCESS] Kết nối MySQL thành công");
  } catch (error) {
    console.error("[ERROR] Lỗi kết nối MySQL:", error.message);
    console.log("\n[INFO] Gợi ý:");
    console.log("   1. MySQL Server có đang chạy?");
    console.log("   2. Kiểm tra thông tin trong .env");
  }
};

module.exports = { sequelize, testConnection, pool };
