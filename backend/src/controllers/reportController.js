const ExcelJS = require("exceljs");
const ParkingSession = require("../models/ParkingSession.model");
const Payment = require("../models/Payment");
const { Op } = require("sequelize");

/**
 * Report Controller - Xuất báo cáo Excel doanh thu
 */
class ReportController {
  /**
   * GET /api/report/export-excel?date=YYYY-MM-DD
   * Xuất file Excel doanh thu trong ngày (hoặc ngày chỉ định)
   */
  async exportExcel(req, res) {
    try {
      const dateStr = req.query.date || new Date().toISOString().split("T")[0];
      const startOfDay = new Date(`${dateStr}T00:00:00.000`);
      const endOfDay = new Date(`${dateStr}T23:59:59.999`);

      // Lấy tất cả session PAID trong ngày
      const sessions = await ParkingSession.findAll({
        where: {
          status: "PAID",
          time_out: {
            [Op.between]: [startOfDay, endOfDay],
          },
        },
        order: [["time_out", "ASC"]],
      });

      // Lấy payment detail cho từng session
      const sessionIds = sessions.map((s) => s.id);
      const payments = await Payment.findAll({
        where: {
          session_id: { [Op.in]: sessionIds },
          status: "paid",
        },
      });
      const paymentMap = {};
      payments.forEach((p) => {
        paymentMap[p.session_id] = p;
      });

      // Tạo workbook
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Bãi Xe Admin";
      workbook.created = new Date();

      const sheet = workbook.addWorksheet("Doanh Thu", {
        pageSetup: { paperSize: 9, orientation: "landscape" },
      });

      // ===== TIÊU ĐỀ =====
      sheet.mergeCells("A1:G1");
      const titleCell = sheet.getCell("A1");
      titleCell.value = `BÁO CÁO DOANH THU NGÀY ${dateStr}`;
      titleCell.font = { bold: true, size: 16, color: { argb: "FF1a56db" } };
      titleCell.alignment = { horizontal: "center", vertical: "middle" };
      sheet.getRow(1).height = 36;

      sheet.mergeCells("A2:G2");
      const subTitle = sheet.getCell("A2");
      subTitle.value = `Tổng số giao dịch: ${sessions.length} | Tổng doanh thu: ${new Intl.NumberFormat("vi-VN").format(
        sessions.reduce((s, r) => s + parseFloat(r.amount || 0), 0)
      )}đ`;
      subTitle.font = { italic: true, size: 11, color: { argb: "FF475569" } };
      subTitle.alignment = { horizontal: "center" };
      sheet.getRow(2).height = 24;

      sheet.addRow([]); // khoảng trống

      // ===== HEADER =====
      const headerRow = sheet.addRow([
        "STT",
        "Biển số xe",
        "Loại xe",
        "Thời gian vào",
        "Thời gian ra",
        "Thời gian thanh toán",
        "Số tiền (VNĐ)",
      ]);

      const headerStyle = {
        font: { bold: true, color: { argb: "FFFFFFFF" } },
        fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF1a56db" } },
        alignment: { horizontal: "center", vertical: "middle" },
        border: {
          top: { style: "thin" }, bottom: { style: "thin" },
          left: { style: "thin" }, right: { style: "thin" },
        },
      };
      headerRow.eachCell((cell) => Object.assign(cell, headerStyle));
      headerRow.height = 28;

      // ===== DỮ LIỆU =====
      const vehicleTypeLabel = {
        motorcycle: "Xe máy",
        car: "Ô tô",
        truck: "Xe tải",
        bus: "Xe buýt",
        other: "Khác",
      };

      const formatVN = (date) => {
        if (!date) return "";
        return new Date(date).toLocaleString("vi-VN", {
          day: "2-digit", month: "2-digit", year: "numeric",
          hour: "2-digit", minute: "2-digit", second: "2-digit",
        });
      };

      let totalRevenue = 0;
      sessions.forEach((session, idx) => {
        const payment = paymentMap[session.id];
        const amount = parseFloat(session.amount || 0);
        totalRevenue += amount;

        const row = sheet.addRow([
          idx + 1,
          session.license_plate,
          vehicleTypeLabel[session.vehicle_type] || session.vehicle_type,
          formatVN(session.time_in),
          formatVN(session.time_out),
          formatVN(payment?.paid_at || session.time_out),
          amount,
        ]);

        const rowStyle = {
          alignment: { vertical: "middle" },
          border: {
            top: { style: "thin", color: { argb: "FFe2e8f0" } },
            bottom: { style: "thin", color: { argb: "FFe2e8f0" } },
            left: { style: "thin", color: { argb: "FFe2e8f0" } },
            right: { style: "thin", color: { argb: "FFe2e8f0" } },
          },
        };

        row.eachCell((cell) => Object.assign(cell, rowStyle));

        // Zebra rows
        if (idx % 2 === 1) {
          row.eachCell((cell) => {
            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFf8fafc" } };
          });
        }

        // Số tiền căn phải + màu xanh
        const amountCell = row.getCell(7);
        amountCell.numFmt = '#,##0 "đ"';
        amountCell.font = { bold: true, color: { argb: "FF16a34a" } };
        amountCell.alignment = { horizontal: "right", vertical: "middle" };

        // STT căn giữa
        row.getCell(1).alignment = { horizontal: "center", vertical: "middle" };
        row.getCell(3).alignment = { horizontal: "center", vertical: "middle" };
        row.height = 24;
      });

      // ===== TỔNG CỘNG =====
      sheet.addRow([]);
      const totalRow = sheet.addRow(["", "", "", "", "", "TỔNG DOANH THU:", totalRevenue]);
      const totalCell = totalRow.getCell(6);
      totalCell.font = { bold: true, size: 13 };
      totalCell.alignment = { horizontal: "right" };
      const totalAmountCell = totalRow.getCell(7);
      totalAmountCell.numFmt = '#,##0 "đ"';
      totalAmountCell.font = { bold: true, size: 14, color: { argb: "FFdc2626" } };
      totalAmountCell.alignment = { horizontal: "right" };
      totalRow.height = 32;

      // ===== COLUMN WIDTH =====
      sheet.getColumn(1).width = 6;
      sheet.getColumn(2).width = 16;
      sheet.getColumn(3).width = 12;
      sheet.getColumn(4).width = 22;
      sheet.getColumn(5).width = 22;
      sheet.getColumn(6).width = 22;
      sheet.getColumn(7).width = 18;

      // ===== TRẢ VỀ FILE =====
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      res.setHeader(
        "Content-Disposition",
        `attachment; filename=doanh-thu-${dateStr}.xlsx`
      );

      await workbook.xlsx.write(res);
      res.end();
    } catch (error) {
      console.error("❌ [Report] Export Excel Error:", error);
      res.status(500).json({
        success: false,
        message: "Lỗi xuất file Excel",
        error: error.message,
      });
    }
  }

  /**
   * GET /api/report/summary?date=YYYY-MM-DD
   * Lấy tổng kết doanh thu ngày (JSON)
   */
  async getDailySummary(req, res) {
    try {
      const dateStr = req.query.date || new Date().toISOString().split("T")[0];
      const startOfDay = new Date(`${dateStr}T00:00:00.000`);
      const endOfDay = new Date(`${dateStr}T23:59:59.999`);

      const sessions = await ParkingSession.findAll({
        where: {
          status: "PAID",
          time_out: { [Op.between]: [startOfDay, endOfDay] },
        },
      });

      const totalRevenue = sessions.reduce(
        (sum, s) => sum + parseFloat(s.amount || 0),
        0
      );
      const byType = {};
      sessions.forEach((s) => {
        byType[s.vehicle_type] = (byType[s.vehicle_type] || 0) + 1;
      });

      return res.json({
        success: true,
        data: {
          date: dateStr,
          totalSessions: sessions.length,
          totalRevenue,
          byVehicleType: byType,
        },
      });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  }
}

module.exports = new ReportController();
