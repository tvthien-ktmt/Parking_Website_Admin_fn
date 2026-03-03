import { apiHelper, setAuthToken, clearAuthToken } from "./api";
import { STORAGE_KEYS } from "@/utils/constants";

/**
 * Authentication Service - Admin Login
 */
class AuthService {
  /**
   * Login admin
   * @param {string} username - Username
   * @param {string} password - Password
   * @returns {Promise<object>} User data and token
   */
  async login(username, password) {
    try {
      const response = await apiHelper.post("/admin/login", {
        username,
        password,
      });

      const { user, token } = response.data.data || response.data;

      // Store token and user info
      setAuthToken(token);
      localStorage.setItem(STORAGE_KEYS.USER_INFO, JSON.stringify(user));

      return {
        success: true,
        data: { user, token },
      };
    } catch (error) {
      console.error("Login error:", error);
      return {
        success: false,
        message:
          error.response?.data?.message ||
          error.message ||
          "Tên đăng nhập hoặc mật khẩu không chính xác",
      };
    }
  }

  /**
   * Logout user
   * @returns {Promise<object>} Logout result
   */
  async logout() {
    try {
      clearAuthToken();
      return {
        success: true,
        message: "Đăng xuất thành công",
      };
    } catch (error) {
      console.error("Logout error:", error);
      clearAuthToken();
      return {
        success: true,
        message: "Đăng xuất thành công",
      };
    }
  }

  /**
   * Get current user info
   * @returns {object|null} User info or null
   */
  getCurrentUser() {
    try {
      const userJson = localStorage.getItem(STORAGE_KEYS.USER_INFO);
      return userJson ? JSON.parse(userJson) : null;
    } catch (error) {
      console.error("Error getting current user:", error);
      return null;
    }
  }

  /**
   * Check if user is authenticated
   * @returns {boolean} True if authenticated
   */
  isAuthenticated() {
    const token = localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN);
    const user = this.getCurrentUser();
    return !!(token && user);
  }

  /**
   * Update user profile
   * @param {object} userData - User data to update
   * @returns {Promise<object>} Update result
   */
  async updateProfile(userData) {
    try {
      const response = await apiHelper.put("/auth/profile", userData);

      // Update stored user info
      const currentUser = this.getCurrentUser();
      const updatedUser = { ...currentUser, ...response.data };
      localStorage.setItem(STORAGE_KEYS.USER_INFO, JSON.stringify(updatedUser));

      return {
        success: true,
        data: updatedUser,
      };
    } catch (error) {
      console.error("Update profile error:", error);
      return {
        success: false,
        message: error.message || "Cập nhật thất bại",
      };
    }
  }

  /**
   * Change password
   * @param {string} oldPassword - Old password
   * @param {string} newPassword - New password
   * @returns {Promise<object>} Change password result
   */
  async changePassword(oldPassword, newPassword) {
    try {
      const response = await apiHelper.post("/auth/change-password", {
        oldPassword,
        newPassword,
      });

      return {
        success: true,
        message: response.data.message || "Đổi mật khẩu thành công",
      };
    } catch (error) {
      console.error("Change password error:", error);
      return {
        success: false,
        message: error.message || "Đổi mật khẩu thất bại",
      };
    }
  }

  /**
   * Verify token
   * @returns {Promise<boolean>} True if token is valid
   */
  async verifyToken() {
    try {
      const response = await apiHelper.get("/auth/verify");
      return response.data.valid || false;
    } catch (error) {
      console.error("Verify token error:", error);
      return false;
    }
  }

  /**
   * Refresh token
   * @returns {Promise<object>} New token
   */
  async refreshToken() {
    try {
      const response = await apiHelper.post("/auth/refresh");
      const { token } = response.data;

      // Update token
      setAuthToken(token);

      return {
        success: true,
        data: { token },
      };
    } catch (error) {
      console.error("Refresh token error:", error);
      return {
        success: false,
        message: error.message || "Làm mới token thất bại",
      };
    }
  }
}

// Export singleton instance
export default new AuthService();
