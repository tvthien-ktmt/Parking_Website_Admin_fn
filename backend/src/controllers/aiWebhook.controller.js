const ParkingSession = require("../models/ParkingSession.model");
const { Op } = require("sequelize");

/**
 * AI Webhook Controller
 * Xử lý các sự kiện từ Jetson Nano / AI Camera
 */
class AIWebhookController {
  /**
   * [1] Xe vào - Nhận diện từ camera
   * POST /api/ai/vehicle-entry
   */
  async vehicleEntry(req, res) {
    try {
      const { license_plate, vehicle_type, camera_id, timestamp, image_url } =
        req.body;

      // Validate dữ liệu
      if (!license_plate) {
        return res.status(400).json({
          success: false,
          message: "Thiếu thông tin biển số xe",
        });
      }

      // Chuẩn hóa biển số
      const normalizedPlate = license_plate.toUpperCase().trim();

      // Kiểm tra xe có đang gửi trong bãi không
      const existingSession = await ParkingSession.findOne({
        where: {
          license_plate: normalizedPlate,
          status: "IN_PARKING",
        },
      });

      if (existingSession) {
        return res.status(409).json({
          success: false,
          message: "Xe này đang gửi trong bãi",
          data: existingSession,
        });
      }

      // Tạo phiên gửi xe mới
      const session = await ParkingSession.create({
        license_plate: normalizedPlate,
        vehicle_type: vehicle_type || "car",
        time_in: timestamp ? new Date(timestamp) : new Date(),
        status: "IN_PARKING",
        payment_status: "pending",
        amount: 0,
        source: "ai_camera",
        camera_id: camera_id || null,
      });

      console.log(` [AI] Xe vào: ${normalizedPlate} | Camera: ${camera_id}`);

      // Emit WebSocket event để Web Admin cập nhật realtime
      const io = req.app.get("io");
      if (io) {
        io.emit("session:created", {
          type: "VEHICLE_ENTRY",
          session: session,
          camera_id: camera_id,
        });
      }

      return res.status(201).json({
        success: true,
        message: "Xe vào thành công",
        data: session,
      });
    } catch (error) {
      console.error(" [AI] Vehicle Entry Error:", error);
      return res.status(500).json({
        success: false,
        message: "Lỗi xử lý xe vào",
        error: error.message,
      });
    }
  }

  /**
   * [2] Xe ra - Nhận diện từ camera + tính phí
   * POST /api/ai/vehicle-exit
   */
  async vehicleExit(req, res) {
    try {
      const { license_plate, camera_id, timestamp } = req.body;

      // Validate
      if (!license_plate) {
        return res.status(400).json({
          success: false,
          message: "Thiếu thông tin biển số xe",
        });
      }

      const normalizedPlate = license_plate.toUpperCase().trim();

      // Tìm phiên gửi xe đang active
      const session = await ParkingSession.findOne({
        where: {
          license_plate: normalizedPlate,
          status: "IN_PARKING",
        },
        order: [["time_in", "DESC"]],
      });

      if (!session) {
        return res.status(404).json({
          success: false,
          message: "Không tìm thấy xe trong bãi",
          license_plate: normalizedPlate,
        });
      }

      // Ghi nhận thời gian ra
      const timeOut = timestamp ? new Date(timestamp) : new Date();
      const timeIn = new Date(session.time_in);

      // Tính phí
      const parkingFee = this.calculateParkingFee(
        session.vehicle_type,
        timeIn,
        timeOut,
      );

      // Cập nhật session
      await session.update({
        time_out: timeOut,
        amount: parkingFee.amount,
        status: "WAIT_PAYMENT",
        payment_status: "pending",
      });

      console.log(
        ` [AI] Xe ra: ${normalizedPlate} | Phí: ${parkingFee.amount}đ | Camera: ${camera_id}`,
      );

      // Emit WebSocket event
      const io = req.app.get("io");
      if (io) {
        io.emit("session:updated", {
          type: "VEHICLE_EXIT",
          session: session,
          parking_fee: parkingFee,
          camera_id: camera_id,
        });
      }

      return res.json({
        success: true,
        message: "Xe ra thành công",
        data: {
          session: session,
          parking_duration: parkingFee.duration,
          parking_fee: parkingFee.amount,
          qr_payment_url: `/api/payment/qr/${session.id}`,
        },
      });
    } catch (error) {
      console.error(" [AI] Vehicle Exit Error:", error);
      return res.status(500).json({
        success: false,
        message: "Lỗi xử lý xe ra",
        error: error.message,
      });
    }
  }

  /**
   * [3] Tính phí đỗ xe
   * Logic: Giá cơ bản 2h đầu, sau đó mỗi 2h +5000đ (car), +2000đ (motorcycle)
   */
  calculateParkingFee(vehicleType, timeIn, timeOut) {
    const durationMs = timeOut - timeIn;
    const durationHours = durationMs / (1000 * 60 * 60);

    // Bảng giá
    const pricing = {
      car: { base: 10000, perBlock: 5000 },
      motorcycle: { base: 5000, perBlock: 2000 },
      motorbike: { base: 5000, perBlock: 2000 },
      bicycle: { base: 2000, perBlock: 1000 },
      truck: { base: 20000, perBlock: 10000 },
      bus: { base: 30000, perBlock: 15000 },
      other: { base: 10000, perBlock: 5000 },
    };

    const price = pricing[vehicleType] || pricing.car;
    const blockSize = 2; // 2 giờ / block

    // Tính số block
    const blocks = Math.ceil(durationHours / blockSize);
    let amount = price.base;

    if (blocks > 1) {
      amount += (blocks - 1) * price.perBlock;
    }

    return {
      duration: durationHours.toFixed(2),
      blocks: blocks,
      amount: amount,
      currency: "VND",
    };
  }

  /**
   * [4] Health check cho Jetson Nano
   * GET /api/ai/health
   */
  async healthCheck(req, res) {
    return res.json({
      success: true,
      message: "AI Webhook API is ready",
      timestamp: new Date(),
      endpoints: {
        vehicle_entry: "POST /api/ai/vehicle-entry",
        vehicle_exit: "POST /api/ai/vehicle-exit",
      },
    });
  }

  /**
   * [5] Lấy thống kê cho Jetson Nano
   * GET /api/ai/stats
   */
  async getStats(req, res) {
    try {
      const stats = {
        total_in_parking: await ParkingSession.count({
          where: { status: "IN_PARKING" },
        }),
        total_sessions: await ParkingSession.count(),
        recent_entries: await ParkingSession.findAll({
          where: { status: "IN_PARKING" },
          order: [["time_in", "DESC"]],
          limit: 10,
          attributes: ["id", "license_plate", "vehicle_type", "time_in"],
        }),
      };

      return res.json({
        success: true,
        data: stats,
      });
    } catch (error) {
      console.error("Get stats error:", error);
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }
}

module.exports = new AIWebhookController();
