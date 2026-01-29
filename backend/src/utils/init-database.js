const { sequelize } = require("../config/database");
const ParkingSession = require("../models/ParkingSession.model");

const initDatabase = async () => {
  try {
    // Đồng bộ database (tạo bảng nếu chưa tồn tại)
    await sequelize.sync({ force: false, alter: true });
    console.log(" Database đã được đồng bộ");

    // Tạo dữ liệu mẫu (nếu cần)
    const sampleCount = await ParkingSession.count();

    if (sampleCount === 0) {
      const sampleData = [
        {
          license_plate: "51A-12345",
          vehicle_type: "car",
          time_in: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 giờ trước
          status: "IN_PARKING",
          payment_status: "pending",
          amount: 0,
        },
        {
          license_plate: "30B-67890",
          vehicle_type: "motorcycle",
          time_in: new Date(Date.now() - 3 * 60 * 60 * 1000),
          time_out: new Date(Date.now() - 30 * 60 * 1000),
          status: "PAID",
          payment_status: "paid",
          amount: 15000,
        },
        {
          license_plate: "29C-54321",
          vehicle_type: "car",
          time_in: new Date(Date.now() - 5 * 60 * 60 * 1000),
          time_out: new Date(Date.now() - 1 * 60 * 60 * 1000),
          status: "WAIT_PAYMENT",
          payment_status: "pending",
          amount: 30000,
        },
      ];

      await ParkingSession.bulkCreate(sampleData);
      console.log(` Đã tạo ${sampleData.length} bản ghi mẫu`);
    }

    console.log(" Khởi tạo database thành công!");
    process.exit(0);
  } catch (error) {
    console.error(" Lỗi khi khởi tạo database:", error);
    process.exit(1);
  }
};

// Chạy nếu được gọi trực tiếp
if (require.main === module) {
  initDatabase();
}

module.exports = initDatabase;
