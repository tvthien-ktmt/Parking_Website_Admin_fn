#!/usr/bin/env node
/**
 * Quick Database Check
 * Kiểm tra table 'payments' có tồn tại không
 */

require("dotenv").config();
const mysql = require("mysql2/promise");

async function checkDatabase() {
  console.log("🔍 Kiểm tra database...\n");

  try {
    const connection = await mysql.createConnection({
      host: process.env.DB_HOST || "localhost",
      user: process.env.DB_USER || "root",
      password: process.env.DB_PASSWORD || "",
      database: process.env.DB_NAME || "parking_system",
    });

    console.log("✅ Kết nối MySQL thành công\n");

    // Check parking_sessions table
    const [sessions] = await connection.query(
      "SHOW TABLES LIKE 'parking_sessions'",
    );

    if (sessions.length > 0) {
      console.log("✅ Table parking_sessions: OK");
    } else {
      console.log("❌ Table parking_sessions: KHÔNG TỒN TẠI");
    }

    // Check payments table
    const [payments] = await connection.query("SHOW TABLES LIKE 'payments'");

    if (payments.length > 0) {
      console.log("✅ Table payments: OK");
    } else {
      console.log("❌ Table payments: KHÔNG TỒN TẠI");
      console.log("\n📝 Cần chạy migration:");
      console.log(
        "   mysql -u root -p parking_system < backend/migrations/002_create_payments_table.sql",
      );
    }

    // Check source & camera_id columns in parking_sessions
    const [columns] = await connection.query(
      "SHOW COLUMNS FROM parking_sessions LIKE 'source'",
    );

    if (columns.length > 0) {
      console.log("✅ Column source: OK");
    } else {
      console.log("❌ Column source: KHÔNG TỒN TẠI");
      console.log("\n📝 Cần chạy migration:");
      console.log(
        "   mysql -u root -p parking_system < backend/migrations/001_add_source_camera_id.sql",
      );
    }

    await connection.end();
    console.log("\n✅ Kiểm tra hoàn tất!");
  } catch (error) {
    console.error("❌ Lỗi:", error.message);
    console.log("\n💡 Kiểm tra:");
    console.log("   1. MySQL có đang chạy?");
    console.log('   2. Database "parking_system" có tồn tại?');
    console.log("   3. Thông tin trong .env có đúng?");
    process.exit(1);
  }
}

checkDatabase();
