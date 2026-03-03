const express = require("express");
const router = express.Router();
const sepayService = require("../services/sepayService");
const crypto = require("crypto");

/**
 * Webhook Routes - Nhận callback từ SePay
 */

/**
 * [0] GET handler - SePay verify URL (gửi GET trước để kiểm tra)
 * GET /api/webhook/sepay
 */
router.get("/sepay", (req, res) => {
  return res.json({ success: true, message: "Webhook endpoint ready" });
});

/**
 * [1] SePay Webhook - Nhận thông báo giao dịch mới
 * POST /api/webhook/sepay
 */
router.post("/sepay", async (req, res) => {
  try {
    console.log("🔔 [Webhook] SePay callback received:");
    console.log("   Raw body:", JSON.stringify(req.body));
    console.log(
      "   Fields: content=%s, transferAmount=%s, id=%s",
      req.body.content || req.body.transaction_content,
      req.body.transferAmount || req.body.amount_in,
      req.body.id,
    );

    const webhookData = req.body;

    // Verify webhook signature (nếu SePay có hỗ trợ)
    // const signature = req.headers['x-sepay-signature'];
    // if (signature) {
    //   const isValid = verifySignature(webhookData, signature);
    //   if (!isValid) {
    //     return res.status(401).json({ success: false, message: 'Invalid signature' });
    //   }
    // }

    // Xử lý webhook
    const result = await sepayService.handleWebhook(webhookData);
    console.log(
      "📋 [Webhook] Processing result:",
      JSON.stringify(result, null, 2),
    );

    if (result.success) {
      // Emit WebSocket event
      const io = req.app.get("io");
      if (io) {
        io.emit("payment:success", {
          payment_code: result.payment.payment_code,
          amount: result.payment.amount,
          session_id: result.payment.session_id,
        });
        console.log(
          "📡 [Webhook] Emitted payment:success for session",
          result.payment.session_id,
        );
      }
    } else {
      console.warn("⚠️ [Webhook] Processing failed:", result.message);
    }

    // Trả về 200 OK cho SePay
    return res.json({
      success: true,
      message: "Webhook processed",
    });
  } catch (error) {
    console.error("❌ [Webhook] Error:", error);
    return res.status(500).json({
      success: false,
      message: "Webhook processing failed",
      error: error.message,
    });
  }
});

/**
 * [2] Test endpoint - Kiểm tra webhook hoạt động
 * GET /api/webhook/test
 */
router.get("/test", (req, res) => {
  return res.json({
    success: true,
    message: "Webhook endpoint is working",
    timestamp: new Date().toISOString(),
  });
});

/**
 * Helper: Verify webhook signature
 */
function verifySignature(data, signature) {
  const secret = process.env.WEBHOOK_SECRET;
  if (!secret) return true; // Skip verification if no secret

  const payload = JSON.stringify(data);
  const hmac = crypto.createHmac("sha256", secret);
  hmac.update(payload);
  const expectedSignature = hmac.digest("hex");

  return signature === expectedSignature;
}

module.exports = router;
