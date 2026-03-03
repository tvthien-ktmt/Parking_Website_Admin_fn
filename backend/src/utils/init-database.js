// Script: Khởi tạo và seeding dữ liệu MySQL
require("dotenv").config({
  path: require("path").join(__dirname, "../../.env"),
});
const { sequelize } = require("../config/database");
const ParkingSession = require("../models/ParkingSession.model");

async function initDatabase() {
  try {
    console.log(" Đang khởi tạo database...");

    // Sync models với database
    await sequelize.sync({ alter: true });
    console.log(" Database sync thành công");

    // Xóa dữ liệu cũ (optional)
    await ParkingSession.destroy({ where: {} });
    console.log("  Dữ liệu cũ đã xóa");

    // Thêm dữ liệu test
    const testSessions = [
      {
        license_plate: "51A-12345",
        vehicle_type: "car",
        status: "IN_PARKING",
        payment_status: "pending",
        amount: 0,
        time_in: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 giờ trước
      },
      {
        license_plate: "51B-54321",
        vehicle_type: "motorcycle",
        status: "IN_PARKING",
        payment_status: "pending",
        amount: 0,
        time_in: new Date(Date.now() - 1 * 60 * 60 * 1000), // 1 giờ trước
      },
      {
        license_plate: "51C-99999",
        vehicle_type: "car",
        status: "PAID",
        payment_status: "paid",
        amount: 20000,
        time_in: new Date(Date.now() - 5 * 60 * 60 * 1000), // 5 giờ trước
        time_out: new Date(Date.now() - 4 * 60 * 60 * 1000), // 4 giờ trước
        paid_at: new Date(Date.now() - 3.9 * 60 * 60 * 1000),
      },
      {
        license_plate: "51D-88888",
        vehicle_type: "truck",
        status: "WAIT_PAYMENT",
        payment_status: "pending",
        amount: 50000,
        time_in: new Date(Date.now() - 3 * 60 * 60 * 1000), // 3 giờ trước
        time_out: new Date(Date.now() - 2.5 * 60 * 60 * 1000), // 2.5 giờ trước
      },
      {
        license_plate: "51E-77777",
        vehicle_type: "car",
        status: "PAID",
        payment_status: "paid",
        amount: 15000,
        time_in: new Date(Date.now() - 10 * 60 * 60 * 1000), // 10 giờ trước
        time_out: new Date(Date.now() - 9 * 60 * 60 * 1000), // 9 giờ trước
        paid_at: new Date(Date.now() - 8.9 * 60 * 60 * 1000),
      },
    ];

    await ParkingSession.bulkCreate(testSessions);
    console.log(` Đã thêm ${testSessions.length} session test`);

    console.log("\n Thống kê:");
    const stats = await ParkingSession.findAll();
    console.log(`   - Tổng cộng: ${stats.length} sessions`);
    console.log(
      `   - Đang gửi: ${stats.filter((s) => s.status === "IN_PARKING").length}`,
    );
    console.log(
      `   - Đã thanh toán: ${stats.filter((s) => s.status === "PAID").length}`,
    );
    console.log(
      `   - Chờ thanh toán: ${stats.filter((s) => s.status === "WAIT_PAYMENT").length}`,
    );

    console.log("\n Khởi tạo database thành công!");
  } catch (error) {
    console.error(" Lỗi khởi tạo database:", error.message);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
}

initDatabase();
