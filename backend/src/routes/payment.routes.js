const express = require("express");
const router = express.Router();
const paymentController = require("../controllers/paymentController");

/**
 * Payment Routes
 */

// [1] Tạo thanh toán mới (generate QR)
router.post("/create", paymentController.createPayment);

// [2] Kiểm tra trạng thái thanh toán
router.get("/status/:payment_code", paymentController.checkStatus);

// [3] Xác minh thanh toán (polling)
router.post("/verify", paymentController.verifyPayment);

// [4] Lấy danh sách thanh toán
router.get("/list", paymentController.getPayments);

// [5] Xác nhận thanh toán thủ công
router.post("/confirm", paymentController.confirmPayment);

// [6] Thu nợ (đổi trạng thái DEBT/UNPAID → PAID)
router.post("/collect-debt", paymentController.collectDebt);

// [7] Đánh dấu xe nợ
router.post("/mark-unpaid", paymentController.markAsUnpaid);

module.exports = router;
