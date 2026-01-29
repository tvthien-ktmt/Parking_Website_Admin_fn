const express = require("express");
const router = express.Router();
const parkingController = require("../controllers/parkingSession.controller");

// ========== ROUTES ==========

// GET /api/parking/sessions - Lấy tất cả sessions
router.get("/sessions", parkingController.getAllSessions);

// GET /api/parking/sessions/active - Lấy xe đang gửi
router.get("/sessions/active", parkingController.getActiveSessions);

// GET /api/parking/sessions/stats - Thống kê
router.get("/sessions/stats", parkingController.getStats);

// GET /api/parking/sessions/:id - Lấy chi tiết 1 session
router.get("/sessions/:id", parkingController.getSessionById);

// POST /api/parking/sessions - Tạo session mới (xe vào)
router.post("/sessions", parkingController.createSession);

// PUT /api/parking/sessions/:id - Cập nhật session
router.put("/sessions/:id", parkingController.updateSession);

// DELETE /api/parking/sessions/:id - Xóa session
router.delete("/sessions/:id", parkingController.deleteSession);

// POST /api/parking/sessions/:id/checkout - Xe ra + tính phí
router.post("/sessions/:id/checkout", parkingController.checkoutSession);

// POST /api/parking/sessions/:id/pay - Thanh toán
router.post("/sessions/:id/pay", parkingController.processPayment);

module.exports = router;
