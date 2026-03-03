const express = require("express");
const router = express.Router();
const aiWebhookController = require("../controllers/aiWebhook.controller");

/**
 * AI Webhook Routes
 * Endpoints cho Jetson Nano / AI Camera
 */

// Health check
router.get("/health", aiWebhookController.healthCheck);

// Stats
router.get("/stats", aiWebhookController.getStats);

// Vehicle Entry (Xe vào)
router.post("/vehicle-entry", aiWebhookController.vehicleEntry);

// Vehicle Exit (Xe ra)
router.post("/vehicle-exit", aiWebhookController.vehicleExit);

module.exports = router;
