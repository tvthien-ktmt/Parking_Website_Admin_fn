const express = require("express");
const router = express.Router();
const AdminController = require("../controllers/adminController");
const { authenticateAdmin } = require("../middlewares/auth");

// Public routes
router.post("/login", AdminController.login);

// Protected routes (require admin authentication)
router.get("/profile", authenticateAdmin, AdminController.getProfile);
router.post(
  "/change-password",
  authenticateAdmin,
  AdminController.changePassword,
);

module.exports = router;
