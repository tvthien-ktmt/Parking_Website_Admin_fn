const express = require("express");
const cors = require("cors");
require("dotenv").config();

const parkingSessionRoutes = require("./routes/parkingSession.routes");

const app = express();

// ========== MIDDLEWARE ==========
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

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

// Parking routes - /api/parking/*
app.use("/api/parking", parkingSessionRoutes);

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
  console.error("❌ Error:", err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || "Internal server error",
    error: process.env.NODE_ENV === "development" ? err : {},
  });
});

module.exports = app;
