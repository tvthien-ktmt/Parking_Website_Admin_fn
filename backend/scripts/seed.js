const mongoose = require("mongoose");
const ParkingSession = require("../src/models/ParkingSession.model");
require("dotenv").config();

const seedSessions = async () => {
  try {
    await mongoose.connect(
      process.env.MONGODB_URI || "mongodb://localhost:27017/parking_db",
    );

    // Xóa dữ liệu cũ
    await ParkingSession.deleteMany({});

    // Tạo dữ liệu mẫu
    const sampleSessions = [
      {
        licensePlate: "51A-123.45",
        vehicleType: "car",
        timeIn: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 giờ trước
        status: "IN_PARKING",
        paymentStatus: "pending",
        cameraIn: "CAM_01",
        amount: 0,
      },
      {
        licensePlate: "30B-678.90",
        vehicleType: "motorcycle",
        timeIn: new Date(Date.now() - 1 * 60 * 60 * 1000), // 1 giờ trước
        timeOut: new Date(Date.now() - 30 * 60 * 1000), // 30 phút trước
        status: "PAID",
        paymentStatus: "paid",
        cameraIn: "CAM_01",
        cameraOut: "CAM_02",
        amount: 15000,
      },
      {
        licensePlate: "29C-543.21",
        vehicleType: "car",
        timeIn: new Date(Date.now() - 3 * 60 * 60 * 1000), // 3 giờ trước
        timeOut: new Date(Date.now() - 30 * 60 * 1000), // 30 phút trước
        status: "WAIT_PAYMENT",
        paymentStatus: "pending",
        cameraIn: "CAM_01",
        cameraOut: "CAM_02",
        amount: 30000,
      },
    ];

    await ParkingSession.insertMany(sampleSessions);

    console.log("Sample data seeded successfully!");
    console.log(`Created ${sampleSessions.length} parking sessions`);

    process.exit(0);
  } catch (error) {
    console.error("Error seeding data:", error);
    process.exit(1);
  }
};

seedSessions();
