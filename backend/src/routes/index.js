const express = require("express");
const router = express.Router();

// Import routes
const adminRoutes = require("./admin.routes");
const parkingSessionRoutes = require("./parkingSession.routes");
const paymentRoutes = require("./payment.routes");
const aiRoutes = require("./ai.routes");
const webhookRoutes = require("./webhook.routes");

/**
 * API Routes Configuration
 */

// Health check
router.get("/health", (req, res) => {
  res.json({
    success: true,
    message: "API is running",
    timestamp: new Date().toISOString(),
  });
});

// Route registration
router.use("/admin", adminRoutes);
router.use("/parking", parkingSessionRoutes);
router.use("/payment", paymentRoutes);
router.use("/ai", aiRoutes);
router.use("/webhook", webhookRoutes);

// 404 handler
router.use("*", (req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found",
    path: req.originalUrl,
  });
});

module.exports = router;
