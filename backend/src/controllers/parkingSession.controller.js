const ParkingSession = require("../models/ParkingSession.model");

class ParkingSessionController {
  // [1] Tạo session mới - Xe vào bãi
  async createSession(req, res) {
    try {
      const { license_plate, vehicle_type, camera_in, image_in } = req.body;

      // Kiểm tra dữ liệu đầu vào
      if (!license_plate) {
        return res.status(400).json({
          success: false,
          message: "Vui lòng nhập biển số xe",
        });
      }

      // Kiểm tra xe đã có trong bãi chưa
      const existingSession = await ParkingSession.findOne({
        where: {
          license_plate: license_plate,
          status: "IN_PARKING",
        },
      });

      if (existingSession) {
        return res.status(409).json({
          success: false,
          message: "Xe đã có trong bãi",
          data: existingSession,
        });
      }

      // Tạo session mới
      const session = await ParkingSession.create({
        license_plate: license_plate.toUpperCase().trim(),
        vehicle_type: vehicle_type || "car",
        camera_in: camera_in || null,
        image_in: image_in || null,
        status: "IN_PARKING",
        payment_status: "pending",
        amount: 0,
      });

      res.status(201).json({
        success: true,
        message: "Đã ghi nhận xe vào bãi",
        data: session,
      });
    } catch (error) {
      console.error("Error creating session:", error);
      res.status(500).json({
        success: false,
        message: "Lỗi server",
        error: error.message,
      });
    }
  }

  // [2] Lấy tất cả sessions
  async getAllSessions(req, res) {
    try {
      const {
        page = 1,
        limit = 20,
        status,
        license_plate,
        start_date,
        end_date,
        sort_by = "time_in",
        order = "DESC",
      } = req.query;

      // Xây dựng điều kiện where
      const where = {};

      if (status) where.status = status;
      if (license_plate) {
        where.license_plate = { [Sequelize.Op.like]: `%${license_plate}%` };
      }
      if (start_date || end_date) {
        where.time_in = {};
        if (start_date) where.time_in[Sequelize.Op.gte] = new Date(start_date);
        if (end_date) where.time_in[Sequelize.Op.lte] = new Date(end_date);
      }

      // Tính toán phân trang
      const offset = (page - 1) * limit;

      // Lấy dữ liệu
      const { count, rows: sessions } = await ParkingSession.findAndCountAll({
        where,
        order: [[sort_by, order]],
        limit: parseInt(limit),
        offset: parseInt(offset),
      });

      res.status(200).json({
        success: true,
        data: sessions,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: count,
          total_pages: Math.ceil(count / limit),
        },
      });
    } catch (error) {
      console.error("Error fetching sessions:", error);
      res.status(500).json({
        success: false,
        message: "Lỗi server",
        error: error.message,
      });
    }
  }

  // [3] Lấy session theo ID
  async getSessionById(req, res) {
    try {
      const { id } = req.params;

      const session = await ParkingSession.findByPk(id);

      if (!session) {
        return res.status(404).json({
          success: false,
          message: "Không tìm thấy session",
        });
      }

      res.status(200).json({
        success: true,
        data: session,
      });
    } catch (error) {
      console.error("Error fetching session:", error);
      res.status(500).json({
        success: false,
        message: "Lỗi server",
        error: error.message,
      });
    }
  }

  // [4] Cập nhật session
  async updateSession(req, res) {
    try {
      const { id } = req.params;
      const updateData = req.body;

      const session = await ParkingSession.findByPk(id);

      if (!session) {
        return res.status(404).json({
          success: false,
          message: "Không tìm thấy session",
        });
      }

      // Cập nhật session
      await session.update(updateData);

      res.status(200).json({
        success: true,
        message: "Cập nhật thành công",
        data: session,
      });
    } catch (error) {
      console.error("Error updating session:", error);
      res.status(500).json({
        success: false,
        message: "Lỗi server",
        error: error.message,
      });
    }
  }

  // [5] Xóa session
  async deleteSession(req, res) {
    try {
      const { id } = req.params;

      const session = await ParkingSession.findByPk(id);

      if (!session) {
        return res.status(404).json({
          success: false,
          message: "Không tìm thấy session",
        });
      }

      // Soft delete - chỉ cập nhật trạng thái
      await session.update({ status: "CANCELLED" });

      res.status(200).json({
        success: true,
        message: "Đã hủy session",
      });
    } catch (error) {
      console.error("Error deleting session:", error);
      res.status(500).json({
        success: false,
        message: "Lỗi server",
        error: error.message,
      });
    }
  }

  // [6] Xe ra bãi + tính phí
  async checkoutSession(req, res) {
    try {
      const { id } = req.params;
      const { camera_out, image_out } = req.body;

      const session = await ParkingSession.findByPk(id);

      if (!session) {
        return res.status(404).json({
          success: false,
          message: "Không tìm thấy session",
        });
      }

      // Kiểm tra trạng thái
      if (session.status !== "IN_PARKING") {
        return res.status(400).json({
          success: false,
          message: "Xe không ở trong bãi",
        });
      }

      // Ghi nhận thời gian ra
      const time_out = new Date();
      const time_in = new Date(session.time_in);

      // Tính thời gian gửi (phút)
      const parking_minutes = Math.floor((time_out - time_in) / (1000 * 60));

      // Tính phí theo loại xe
      let amount = this.calculateParkingFee(
        parking_minutes,
        session.vehicle_type,
      );

      // Cập nhật session
      await session.update({
        time_out: time_out,
        camera_out: camera_out || null,
        image_out: image_out || null,
        status: "WAIT_PAYMENT",
        amount: amount,
        updated_at: new Date(),
      });

      res.status(200).json({
        success: true,
        message: "Đã ghi nhận xe ra bãi",
        data: {
          ...session.toJSON(),
          parking_duration: parking_minutes,
          amount_formatted: new Intl.NumberFormat("vi-VN", {
            style: "currency",
            currency: "VND",
          }).format(amount),
        },
      });
    } catch (error) {
      console.error("Error during checkout:", error);
      res.status(500).json({
        success: false,
        message: "Lỗi server",
        error: error.message,
      });
    }
  }

  // [7] Tính phí đỗ xe
  calculateParkingFee(minutes, vehicleType) {
    // Bảng giá mẫu
    const priceTable = {
      motorcycle: {
        first_hour: 5000,
        next_30_minutes: 2000,
      },
      car: {
        first_hour: 10000,
        next_30_minutes: 5000,
      },
      truck: {
        first_hour: 20000,
        next_30_minutes: 10000,
      },
      bus: {
        first_hour: 30000,
        next_30_minutes: 15000,
      },
      other: {
        first_hour: 15000,
        next_30_minutes: 7000,
      },
    };

    const prices = priceTable[vehicleType] || priceTable.car;

    if (minutes <= 15) {
      return 0; // Miễn phí 15 phút đầu
    } else if (minutes <= 60) {
      return prices.first_hour; // Giờ đầu tiên
    } else {
      const extra_blocks = Math.ceil((minutes - 60) / 30);
      return prices.first_hour + extra_blocks * prices.next_30_minutes;
    }
  }

  // [8] Thanh toán
  async processPayment(req, res) {
    try {
      const { id } = req.params;
      const { payment_method = "cash", sepay_transaction_id } = req.body;

      const session = await ParkingSession.findByPk(id);

      if (!session) {
        return res.status(404).json({
          success: false,
          message: "Không tìm thấy session",
        });
      }

      // Kiểm tra trạng thái
      if (session.status !== "WAIT_PAYMENT") {
        return res.status(400).json({
          success: false,
          message: "Không thể thanh toán cho session này",
        });
      }

      // Cập nhật thanh toán
      const updateData = {
        status: "PAID",
        payment_status: "paid",
        payment_method: payment_method,
        paid_at: new Date(),
      };

      if (payment_method === "sepay" && sepay_transaction_id) {
        updateData.sepay_transaction_id = sepay_transaction_id;
      }

      await session.update(updateData);

      res.status(200).json({
        success: true,
        message: "Thanh toán thành công",
        data: session,
      });
    } catch (error) {
      console.error("Error processing payment:", error);
      res.status(500).json({
        success: false,
        message: "Lỗi server",
        error: error.message,
      });
    }
  }

  // [9] Lấy xe đang trong bãi
  async getActiveSessions(req, res) {
    try {
      const sessions = await ParkingSession.findAll({
        where: { status: "IN_PARKING" },
        order: [["time_in", "ASC"]],
      });

      res.status(200).json({
        success: true,
        count: sessions.length,
        data: sessions,
      });
    } catch (error) {
      console.error("Error fetching active sessions:", error);
      res.status(500).json({
        success: false,
        message: "Lỗi server",
        error: error.message,
      });
    }
  }

  // [10] Thống kê
  async getStats(req, res) {
    try {
      const { start_date, end_date } = req.query;

      // Điều kiện thời gian
      const where = {};
      if (start_date || end_date) {
        where.time_in = {};
        if (start_date) where.time_in[Sequelize.Op.gte] = new Date(start_date);
        if (end_date) where.time_in[Sequelize.Op.lte] = new Date(end_date);
      }

      // Tổng số session
      const totalSessions = await ParkingSession.count({ where });

      // Số lượng theo trạng thái
      const statusCounts = await ParkingSession.findAll({
        where,
        attributes: [
          "status",
          [Sequelize.fn("COUNT", Sequelize.col("id")), "count"],
        ],
        group: ["status"],
      });

      // Doanh thu
      const revenueResult = await ParkingSession.findOne({
        where: {
          ...where,
          status: "PAID",
        },
        attributes: [
          [Sequelize.fn("SUM", Sequelize.col("amount")), "total_revenue"],
        ],
      });

      // Thống kê theo loại xe
      const vehicleStats = await ParkingSession.findAll({
        where,
        attributes: [
          "vehicle_type",
          [Sequelize.fn("COUNT", Sequelize.col("id")), "count"],
          [Sequelize.fn("SUM", Sequelize.col("amount")), "total_amount"],
        ],
        group: ["vehicle_type"],
      });

      const stats = {
        total_sessions: totalSessions,
        status_counts: statusCounts.reduce((acc, item) => {
          acc[item.status] = parseInt(item.get("count"));
          return acc;
        }, {}),
        total_revenue: revenueResult
          ? parseFloat(revenueResult.get("total_revenue") || 0)
          : 0,
        vehicle_stats: vehicleStats.map((item) => ({
          vehicle_type: item.vehicle_type,
          count: parseInt(item.get("count")),
          total_amount: parseFloat(item.get("total_amount") || 0),
        })),
      };

      res.status(200).json({
        success: true,
        data: stats,
      });
    } catch (error) {
      console.error("Error fetching stats:", error);
      res.status(500).json({
        success: false,
        message: "Lỗi server",
        error: error.message,
      });
    }
  }
}

module.exports = new ParkingSessionController();
