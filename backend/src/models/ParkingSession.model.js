const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const ParkingSession = sequelize.define(
  "ParkingSession",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },

    // Thông tin xe
    license_plate: {
      type: DataTypes.STRING(20),
      allowNull: false,
      validate: {
        notEmpty: true,
      },
    },

    vehicle_type: {
      type: DataTypes.ENUM("car", "motorcycle", "truck", "bus", "other"),
      allowNull: false,
      defaultValue: "car",
    },

    // Thời gian
    time_in: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },

    time_out: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    // Trạng thái
    status: {
      type: DataTypes.ENUM(
        "IN_PARKING",
        "WAIT_PAYMENT",
        "PAID",
        "UNPAID",
        "DEBT",
        "CANCELLED",
      ),
      allowNull: false,
      defaultValue: "IN_PARKING",
    },

    payment_status: {
      type: DataTypes.ENUM("pending", "paid", "unpaid", "failed"),
      allowNull: false,
      defaultValue: "pending",
    },

    // Thông tin thanh toán
    amount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0.0,
    },

    currency: {
      type: DataTypes.STRING(3),
      allowNull: false,
      defaultValue: "VND",
    },

    // Thông tin camera
    camera_in: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },

    camera_out: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },

    image_in: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },

    image_out: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },

    // Thông tin thêm
    notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },

    // Thông tin thanh toán SePay (nếu có)
    sepay_transaction_id: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },

    sepay_qr_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },

    // Metadata
    created_by: {
      type: DataTypes.STRING(100),
      allowNull: true,
      defaultValue: "system",
    },
  },
  {
    tableName: "parking_sessions",
    timestamps: true, // Tự động thêm created_at, updated_at
    indexes: [
      {
        name: "idx_license_plate",
        fields: ["license_plate"],
      },
      {
        name: "idx_status",
        fields: ["status"],
      },
      {
        name: "idx_time_in",
        fields: ["time_in"],
      },
      {
        name: "idx_license_plate_status",
        fields: ["license_plate", "status"],
      },
    ],
  },
);

module.exports = ParkingSession;
