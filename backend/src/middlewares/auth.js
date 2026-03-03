const jwt = require("jsonwebtoken");
const { errorResponse } = require("../utils/response");

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key-change-this";

// Middleware xác thực admin
const authenticateAdmin = (req, res, next) => {
  try {
    const token = req.headers.authorization?.replace("Bearer ", "");

    if (!token) {
      return errorResponse(res, "Vui lòng đăng nhập", 401);
    }

    const decoded = jwt.verify(token, JWT_SECRET);

    if (decoded.role !== "admin") {
      return errorResponse(res, "Bạn không có quyền truy cập", 403);
    }

    req.admin = decoded;
    next();
  } catch (error) {
    if (error.name === "JsonWebTokenError") {
      return errorResponse(res, "Token không hợp lệ", 401);
    }
    if (error.name === "TokenExpiredError") {
      return errorResponse(res, "Token đã hết hạn", 401);
    }
    return errorResponse(res, "Xác thực thất bại", 401);
  }
};

// Middleware xác thực cả admin và user
const authenticate = (req, res, next) => {
  try {
    const token = req.headers.authorization?.replace("Bearer ", "");

    if (!token) {
      return errorResponse(res, "Vui lòng đăng nhập", 401);
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    if (error.name === "JsonWebTokenError") {
      return errorResponse(res, "Token không hợp lệ", 401);
    }
    if (error.name === "TokenExpiredError") {
      return errorResponse(res, "Token đã hết hạn", 401);
    }
    return errorResponse(res, "Xác thực thất bại", 401);
  }
};

module.exports = {
  authenticateAdmin,
  authenticate,
};
