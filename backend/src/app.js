const express = require("express");
const cors = require("cors");
require("dotenv").config();

const parkingSessionRoutes = require("./routes/parkingSession.routes");
const aiRoutes = require("./routes/ai.routes");
const paymentRoutes = require("./routes/payment.routes");
const webhookRoutes = require("./routes/webhook.routes");
const adminRoutes = require("./routes/admin.routes");
const reportRoutes = require("./routes/report.routes");

const app = express();

// ========== MIDDLEWARE ==========

// Parse JSON trước - PHẢI đứng trước mọi middleware khác đọc body
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// [DEBUG] Log webhook/external requests - đứng SAU express.json() để đọc req.body
app.use((req, res, next) => {
  const isWebhook = req.path.includes("webhook");
  const isExternal =
    req.headers["cf-connecting-ip"] ||
    req.headers["x-forwarded-for"] ||
    req.headers["x-real-ip"];
  if (isWebhook || isExternal) {
    console.log(`\n🌐 [INCOMING] ${req.method} ${req.path}`);
    console.log(
      `   IP: ${req.headers["x-forwarded-for"] || req.headers["x-real-ip"] || req.ip}`,
    );
    console.log(`   User-Agent: ${req.headers["user-agent"]}`);
    console.log(`   Content-Type: ${req.headers["content-type"]}`);
    if (req.method === "POST" && req.body) {
      console.log(`   Body: ${JSON.stringify(req.body).substring(0, 500)}`);
    }
  }
  next();
});

// ========== ROUTES ==========

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    status: "OK",
    message: "Backend is running",
    timestamp: new Date(),
  });
});

// Admin routes - /api/admin/*
app.use("/api/admin", adminRoutes);

// Parking routes - /api/parking/*
app.use("/api/parking", parkingSessionRoutes);

// AI Webhook routes - /api/ai/*
app.use("/api/ai", aiRoutes);

// Payment routes - /api/payment/*
app.use("/api/payment", paymentRoutes);

// Webhook routes - /api/webhook/*
app.use("/api/webhook", webhookRoutes);

// Report routes - /api/report/*
app.use("/api/report", reportRoutes);

// Root route
app.get("/", (req, res) => {
  res.json({
    message: "Smart Parking Admin Backend",
    version: "1.0.0",
    endpoints: {
      health: "/api/health",
      parking: "/api/parking/sessions",
    },
  });
});

// ========== ERROR HANDLING ==========

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
    path: req.path,
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error(" Error:", err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || "Internal server error",
    error: process.env.NODE_ENV === "development" ? err : {},
  });
});

module.exports = app;
