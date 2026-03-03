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

    license_plate: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },

    vehicle_type: {
      type: DataTypes.ENUM("car", "motorcycle", "truck", "bus", "other"),
      allowNull: false,
      defaultValue: "car",
    },

    time_in: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },

    time_out: {
      type: DataTypes.DATE,
      allowNull: true,
    },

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

    amount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0.0,
    },

    source: {
      type: DataTypes.ENUM("manual", "ai_camera"),
      allowNull: false,
      defaultValue: "manual",
    },

    camera_id: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
  },
  {
    tableName: "parking_sessions",
    timestamps: false,
  },
);

module.exports = ParkingSession;
