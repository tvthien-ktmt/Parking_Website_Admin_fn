const ParkingSession = require("../models/ParkingSession.model");
const { Op } = require("sequelize");

function calculateParkingFee(minutes, vehicleType) {
  const prices = {
    motorcycle: { first_hour: 5000, per_30min: 2000 },
    car: { first_hour: 10000, per_30min: 5000 },
    truck: { first_hour: 20000, per_30min: 10000 },
    bus: { first_hour: 30000, per_30min: 15000 },
    other: { first_hour: 15000, per_30min: 7000 },
  };
  const price = prices[vehicleType] || prices.car;
  if (minutes <= 15) return 2000; // Phí tối thiểu khi vào bãi
  if (minutes <= 60) return price.first_hour;
  const blocks = Math.ceil((minutes - 60) / 30);
  return price.first_hour + blocks * price.per_30min;
}

class ParkingSessionController {
  // [1] Lấy tất cả sessions
  async getAllSessions(req, res) {
    try {
      const {
        page = 1,
        limit = 20,
        status,
        license_plate,
        sort_by = "time_in",
        order = "DESC",
      } = req.query;

      // Xây dựng điều kiện where
      const where = {};
      if (status) {
        const statusList = status
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        where.status =
          statusList.length > 1 ? { [Op.in]: statusList } : statusList[0];
      }
      if (license_plate) {
        where.license_plate = { [Op.like]: `%${license_plate}%` };
      }

      // Phân trang
      const offset = (parseInt(page) - 1) * parseInt(limit);

      // Lấy dữ liệu
      const { count, rows } = await ParkingSession.findAndCountAll({
        where,
        order: [[sort_by, order.toUpperCase()]],
        limit: parseInt(limit),
        offset: parseInt(offset),
      });

      res.json({
        success: true,
        data: rows,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: count,
          total_pages: Math.ceil(count / parseInt(limit)),
        },
      });
    } catch (error) {
      console.error("getAllSessions error:", error);
      res.status(500).json({
        success: false,
        message: "Lỗi lấy danh sách xe",
        error: error.message,
      });
    }
  }

  // [2] Lấy xe đang gửi (IN_PARKING)
  async getActiveSessions(req, res) {
    try {
      const sessions = await ParkingSession.findAll({
        where: { status: "IN_PARKING" },
        order: [["time_in", "ASC"]],
      });

      res.json({
        success: true,
        count: sessions.length,
        data: sessions,
      });
    } catch (error) {
      console.error("getActiveSessions error:", error);
      res.status(500).json({
        success: false,
        message: "Lỗi lấy danh sách xe đang gửi",
        error: error.message,
      });
    }
  }

  // [3] Lấy chi tiết session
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

      res.json({
        success: true,
        data: session,
      });
    } catch (error) {
      console.error("getSessionById error:", error);
      res.status(500).json({
        success: false,
        message: "Lỗi lấy chi tiết xe",
        error: error.message,
      });
    }
  }

  // [4] Tạo session mới (xe vào)
  async createSession(req, res) {
    try {
      const { license_plate, vehicle_type } = req.body;

      // Validate
      if (!license_plate) {
        return res.status(400).json({
          success: false,
          message: "Vui lòng nhập biển số xe",
        });
      }

      // Check xe đang có trong bãi
      const existing = await ParkingSession.findOne({
        where: {
          license_plate: license_plate.toUpperCase(),
          status: "IN_PARKING",
        },
      });

      if (existing) {
        return res.status(409).json({
          success: false,
          message: "Xe này đang gửi trong bãi",
        });
      }

      // Tạo mới
      const session = await ParkingSession.create({
        license_plate: license_plate.toUpperCase(),
        vehicle_type: vehicle_type || "car",
        status: "IN_PARKING",
        payment_status: "pending",
        amount: 0,
        source: "manual",
        camera_id: null,
      });

      res.status(201).json({
        success: true,
        message: "Xe vào thành công",
        data: session,
      });
    } catch (error) {
      console.error("createSession error:", error);
      res.status(500).json({
        success: false,
        message: "Lỗi tạo session",
        error: error.message,
      });
    }
  }

  // [5] Cập nhật session
  async updateSession(req, res) {
    try {
      const { id } = req.params;
      const session = await ParkingSession.findByPk(id);

      if (!session) {
        return res.status(404).json({
          success: false,
          message: "Không tìm thấy session",
        });
      }

      await session.update(req.body);

      res.json({
        success: true,
        message: "Cập nhật thành công",
        data: session,
      });
    } catch (error) {
      console.error("updateSession error:", error);
      res.status(500).json({
        success: false,
        message: "Lỗi cập nhật",
        error: error.message,
      });
    }
  }

  // [6] Xóa session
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

      await session.destroy();

      res.json({
        success: true,
        message: "Xóa thành công",
      });
    } catch (error) {
      console.error("deleteSession error:", error);
      res.status(500).json({
        success: false,
        message: "Lỗi xóa",
        error: error.message,
      });
    }
  }

  // [7] Xe ra + tính phí
  async checkoutSession(req, res) {
    try {
      const { id } = req.params;
      const session = await ParkingSession.findByPk(id);

      if (!session) {
        return res.status(404).json({
          success: false,
          message: "Không tìm thấy session",
        });
      }

      if (session.status !== "IN_PARKING") {
        return res.status(400).json({
          success: false,
          message: "Xe không ở trong bãi",
        });
      }

      // Tính phí
      const time_out = new Date();
      const time_in = new Date(session.time_in);
      const minutes = Math.floor((time_out - time_in) / (1000 * 60));

      const amount = calculateParkingFee(minutes, session.vehicle_type);

      // Cập nhật
      await session.update({
        time_out,
        status: "WAIT_PAYMENT",
        amount,
      });

      res.json({
        success: true,
        message: "Tính phí thành công",
        data: {
          ...session.toJSON(),
          parking_duration_minutes: minutes,
          amount_formatted: new Intl.NumberFormat("vi-VN", {
            style: "currency",
            currency: "VND",
          }).format(amount),
        },
      });
    } catch (error) {
      console.error("checkoutSession error:", error);
      res.status(500).json({
        success: false,
        message: "Lỗi tính phí",
        error: error.message,
      });
    }
  }

  // [9] Thanh toán
  async processPayment(req, res) {
    try {
      const { id } = req.params;
      const { payment_method = "cash" } = req.body;

      const session = await ParkingSession.findByPk(id);

      if (!session) {
        return res.status(404).json({
          success: false,
          message: "Không tìm thấy session",
        });
      }

      if (session.status !== "WAIT_PAYMENT") {
        return res.status(400).json({
          success: false,
          message: "Session không ở trạng thái chờ thanh toán",
        });
      }

      await session.update({
        status: "PAID",
        payment_status: "paid",
      });

      res.json({
        success: true,
        message: "Thanh toán thành công",
        data: session,
      });
    } catch (error) {
      console.error("processPayment error:", error);
      res.status(500).json({
        success: false,
        message: "Lỗi thanh toán",
        error: error.message,
      });
    }
  }

  // [10] Thống kê
  async getStats(req, res) {
    try {
      const stats = {
        total: await ParkingSession.count(),
        in_parking: await ParkingSession.count({
          where: { status: "IN_PARKING" },
        }),
        paid: await ParkingSession.count({ where: { status: "PAID" } }),
        unpaid: await ParkingSession.count({
          where: { status: ["WAIT_PAYMENT", "UNPAID", "DEBT"] },
        }),
      };

      // Tính doanh thu hôm nay
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const todayRevenue = await ParkingSession.sum("amount", {
        where: {
          status: "PAID",
          time_out: { [Op.gte]: today },
        },
      });

      res.json({
        success: true,
        data: {
          ...stats,
          today_revenue: todayRevenue || 0,
        },
      });
    } catch (error) {
      console.error("getStats error:", error);
      res.status(500).json({
        success: false,
        message: "Lỗi lấy thống kê",
        error: error.message,
      });
    }
  }
}

module.exports = new ParkingSessionController();
