const { pool: db } = require("../config/database");
const bcrypt = require("bcrypt");

class Admin {
  // Tạo admin mới
  static async create({ username, password, fullName, email }) {
    const hashedPassword = await bcrypt.hash(password, 10);
    const [result] = await db.execute(
      "INSERT INTO admins (username, password, full_name, email) VALUES (?, ?, ?, ?)",
      [username, hashedPassword, fullName, email || null],
    );
    return result.insertId;
  }

  // Tìm admin theo username
  static async findByUsername(username) {
    const [rows] = await db.execute("SELECT * FROM admins WHERE username = ?", [
      username,
    ]);
    return rows[0];
  }

  // Tìm admin theo ID
  static async findById(id) {
    const [rows] = await db.execute(
      "SELECT id, username, full_name, email, role, created_at FROM admins WHERE id = ?",
      [id],
    );
    return rows[0];
  }

  // Verify password
  static async verifyPassword(plainPassword, hashedPassword) {
    return await bcrypt.compare(plainPassword, hashedPassword);
  }

  // Cập nhật thông tin admin
  static async update(id, { fullName, email }) {
    const [result] = await db.execute(
      "UPDATE admins SET full_name = ?, email = ? WHERE id = ?",
      [fullName, email, id],
    );
    return result.affectedRows > 0;
  }

  // Đổi mật khẩu
  static async changePassword(id, newPassword) {
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    const [result] = await db.execute(
      "UPDATE admins SET password = ? WHERE id = ?",
      [hashedPassword, id],
    );
    return result.affectedRows > 0;
  }
}

module.exports = Admin;
