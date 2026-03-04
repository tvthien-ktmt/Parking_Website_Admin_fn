import React, { useState } from "react";
import { useParkingData } from "@/hooks/useParkingData";
import { useWebSocket } from "@/hooks/useWebSocket";
import PaymentHistory from "@/components/payment/PaymentHistory";
import paymentService from "@/services/paymentService";
import { exportInvoicePDF } from "@/utils/invoicePDF";
import { STORAGE_KEYS } from "@/utils/constants";
import { API_BASE_URL } from "@/utils/constants";

const PaidParking = () => {
  const { paidSessions, isLoading, refreshData } = useParkingData();
  const [selectedDate, setSelectedDate] = useState("");
  const [isExporting, setIsExporting] = useState(false);

  // WebSocket for real-time updates
  useWebSocket(
    (data) => {
      console.log("PaidParking received update:", data);
      refreshData();
    },
    (data) => {
      console.log("PaidParking received payment:", data);
      refreshData();
    },
  );

  // Filter by today by default
  const today = new Date().toISOString().split("T")[0];
  const filteredSessions = selectedDate
    ? paidSessions.filter(
        (s) =>
          new Date(s.time_out).toISOString().split("T")[0] === selectedDate,
      )
    : paidSessions.filter(
        (s) => new Date(s.time_out).toISOString().split("T")[0] === today,
      );

  // Tổng doanh thu hiển thị
  const totalRevenue = filteredSessions.reduce(
    (sum, s) => sum + parseFloat(s.amount || 0),
    0
  );

  // Xuất hóa đơn PDF cho từng xe
  const handlePrint = (session) => {
    exportInvoicePDF(session, { payment_method: "sepay" });
  };

  // Xuất Excel doanh thu ngày
  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      const date = selectedDate || today;
      const token = localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN);

      const response = await fetch(
        `${API_BASE_URL}/report/export-excel?date=${date}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        const err = await response.json();
        alert(err.message || "Lỗi xuất Excel");
        return;
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `doanh-thu-${date}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Export Excel error:", error);
      alert("Có lỗi xảy ra khi xuất file Excel");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-card rounded-2xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 mb-2 flex items-center gap-2">
              Đã thanh toán
              <span className="px-3 py-1 rounded-full bg-green-100 text-green-700 text-sm">
                {filteredSessions.length}
              </span>
            </h2>
            <p className="text-slate-600">
              Tổng doanh thu:{" "}
              <span className="font-bold text-green-700">
                {new Intl.NumberFormat("vi-VN").format(totalRevenue)}đ
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Date filter */}
            <div className="flex items-center gap-2">
              <label className="text-sm font-medium text-slate-700">Ngày:</label>
              <input
                type="date"
                value={selectedDate || today}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="input w-auto"
              />
            </div>

            {/* Nút xuất Excel */}
            <button
              onClick={handleExportExcel}
              disabled={isExporting}
              className="btn btn-primary inline-flex items-center gap-2"
            >
              {isExporting ? (
                <>Đang xuất...</>
              ) : (
                <>Xuất Excel</>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Payment History */}
      <div className="glass-card rounded-2xl overflow-hidden p-6">
        <PaymentHistory
          payments={filteredSessions}
          isLoading={isLoading}
          onPrint={handlePrint}
          onExport={handleExportExcel}
        />
      </div>
    </div>
  );
};

export default PaidParking;
