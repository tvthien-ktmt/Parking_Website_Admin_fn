#!/usr/bin/env node
/**
 * Run Database Migrations
 * Chạy migrations cho database
 */

require("dotenv").config();
const mysql = require("mysql2/promise");
const fs = require("fs");
const path = require("path");

async function runMigrations() {
  console.log("🚀 Bắt đầu chạy migrations...\n");

  try {
    const connection = await mysql.createConnection({
      host: process.env.DB_HOST || "localhost",
      user: process.env.DB_USER || "root",
      password: process.env.DB_PASSWORD || "",
      database: process.env.DB_NAME || "parking_system",
      multipleStatements: true, // Cho phép chạy nhiều câu lệnh
    });

    console.log("✅ Kết nối MySQL thành công\n");

    // Migration 1: Add source and camera_id
    console.log("[1/2] Chạy migration: 001_add_source_camera_id.sql");
    const migration1Path = path.join(
      __dirname,
      "migrations",
      "001_add_source_camera_id.sql",
    );
    const migration1SQL = fs.readFileSync(migration1Path, "utf8");

    try {
      await connection.query(migration1SQL);
      console.log("✅ Migration 001 thành công!\n");
    } catch (error) {
      if (error.code === "ER_DUP_FIELDNAME") {
        console.log("⚠️  Column đã tồn tại - bỏ qua\n");
      } else {
        throw error;
      }
    }

    // Migration 2: Create payments table
    console.log("[2/2] Chạy migration: 002_create_payments_table.sql");
    const migration2Path = path.join(
      __dirname,
      "migrations",
      "002_create_payments_table.sql",
    );
    const migration2SQL = fs.readFileSync(migration2Path, "utf8");

    try {
      await connection.query(migration2SQL);
      console.log("✅ Migration 002 thành công!\n");
    } catch (error) {
      if (error.code === "ER_TABLE_EXISTS_ERROR") {
        console.log("⚠️  Table đã tồn tại - bỏ qua\n");
      } else {
        throw error;
      }
    }

    await connection.end();

    console.log("═══════════════════════════════════════");
    console.log("  ✅ MIGRATIONS HOÀN TẤT!");
    console.log("═══════════════════════════════════════\n");
    console.log("Giờ có thể chạy: npm run dev\n");
  } catch (error) {
    console.error("❌ Lỗi:", error.message);
    console.log("\n💡 Kiểm tra:");
    console.log("   1. MySQL có đang chạy?");
    console.log('   2. Database "parking_system" có tồn tại?');
    console.log("   3. Thông tin trong .env có đúng?");
    process.exit(1);
  }
}

runMigrations();
