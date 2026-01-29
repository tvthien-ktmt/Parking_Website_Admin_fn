const express = require("express");
const router = express.Router();
const parkingController = require("../controllers/parkingSession.controller");

// CRUD cơ bản
router.post("/", parkingController.createSession); // Xe vào
router.get("/", parkingController.getAllSessions); // Danh sách
router.get("/active", parkingController.getActiveSessions); // Xe đang trong bãi
router.get("/stats", parkingController.getStats); // Thống kê
router.get("/:id", parkingController.getSessionById); // Chi tiết
router.put("/:id", parkingController.updateSession); // Cập nhật
router.delete("/:id", parkingController.deleteSession); // Xóa

// Nghiệp vụ
router.post("/:id/checkout", parkingController.checkoutSession); // Xe ra
router.post("/:id/pay", parkingController.processPayment); // Thanh toán

module.exports = router;
