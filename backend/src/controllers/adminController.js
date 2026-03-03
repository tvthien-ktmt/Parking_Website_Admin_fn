const jwt = require("jsonwebtoken");
const Admin = require("../models/Admin");
const { successResponse, errorResponse } = require("../utils/response");

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key-change-this";
const JWT_EXPIRES_IN = "7d";

class AdminController {
  // Đăng nhập admin
  static async login(req, res, next) {
    try {
      const { username, password } = req.body;

      // Validate
      if (!username || !password) {
        return errorResponse(
          res,
          "Vui lòng nhập tên đăng nhập và mật khẩu",
          400,
        );
      }

      // Tìm admin
      const admin = await Admin.findByUsername(username);
      if (!admin) {
        return errorResponse(
          res,
          "Tên đăng nhập hoặc mật khẩu không đúng",
          401,
        );
      }

      // Verify password
      const isValidPassword = await Admin.verifyPassword(
        password,
        admin.password,
      );
      if (!isValidPassword) {
        return errorResponse(
          res,
          "Tên đăng nhập hoặc mật khẩu không đúng",
          401,
        );
      }

      // Tạo JWT token
      const token = jwt.sign(
        {
          adminId: admin.id,
          username: admin.username,
          role: "admin",
        },
        JWT_SECRET,
        { expiresIn: JWT_EXPIRES_IN },
      );

      return successResponse(res, {
        message: "Đăng nhập thành công",
        token,
        user: {
          id: admin.id,
          username: admin.username,
          fullName: admin.full_name,
          email: admin.email,
          role: "admin",
        },
      });
    } catch (error) {
      next(error);
    }
  }

  // Lấy thông tin profile admin
  static async getProfile(req, res, next) {
    try {
      const adminId = req.admin.adminId;

      const admin = await Admin.findById(adminId);
      if (!admin) {
        return errorResponse(res, "Không tìm thấy admin", 404);
      }

      return successResponse(res, {
        user: admin,
      });
    } catch (error) {
      next(error);
    }
  }

  // Đổi mật khẩu
  static async changePassword(req, res, next) {
    try {
      const adminId = req.admin.adminId;
      const { oldPassword, newPassword } = req.body;

      if (!oldPassword || !newPassword) {
        return errorResponse(
          res,
          "Vui lòng nhập mật khẩu cũ và mật khẩu mới",
          400,
        );
      }

      if (newPassword.length < 6) {
        return errorResponse(res, "Mật khẩu mới phải có ít nhất 6 ký tự", 400);
      }

      // Lấy admin hiện tại
      const admin = await Admin.findByUsername(req.admin.username);
      if (!admin) {
        return errorResponse(res, "Không tìm thấy admin", 404);
      }

      // Verify mật khẩu cũ
      const isValid = await Admin.verifyPassword(oldPassword, admin.password);
      if (!isValid) {
        return errorResponse(res, "Mật khẩu cũ không đúng", 400);
      }

      // Đổi mật khẩu
      await Admin.changePassword(adminId, newPassword);

      return successResponse(res, {
        message: "Đổi mật khẩu thành công",
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = AdminController;
