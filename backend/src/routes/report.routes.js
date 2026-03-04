const express = require("express");
const router = express.Router();
const reportController = require("../controllers/reportController");
const { authenticateAdmin } = require("../middlewares/auth");

// GET /api/report/export-excel?date=YYYY-MM-DD
router.get("/export-excel", authenticateAdmin, (req, res) =>
  reportController.exportExcel(req, res)
);

// GET /api/report/summary?date=YYYY-MM-DD
router.get("/summary", authenticateAdmin, (req, res) =>
  reportController.getDailySummary(req, res)
);

module.exports = router;
