import jsPDF from "jspdf";
import html2canvas from "html2canvas";

/**
 * Xuất hóa đơn receipt dạng PDF - hỗ trợ tiếng Việt đầy đủ
 * @param {object} session - Thông tin parking session
 * @param {object} payment - Thông tin thanh toán
 */
export const exportInvoicePDF = async (session, payment = null) => {
  const vehicleLabel = {
    motorcycle: "Xe máy",
    car: "Ô tô",
    truck: "Xe tải",
    bus: "Xe buýt",
    other: "Khác",
  };

  const formatVN = (date) => {
    if (!date) return "---";
    return new Date(date).toLocaleString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const formatCurrency = (amount) => {
    const num = Math.round(parseFloat(amount || 0));
    return num.toLocaleString("vi-VN") + "đ";
  };

  const getDuration = () => {
    const t1 = session.time_in ? new Date(session.time_in) : null;
    const t2 = session.time_out ? new Date(session.time_out) : new Date();
    if (!t1) return "---";
    const mins = Math.floor((t2 - t1) / 60000);
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return h > 0 ? `${h} giờ ${m} phút` : `${m} phút`;
  };

  const method =
    payment?.payment_method === "sepay"
      ? "Chuyển khoản QR (SePay)"
      : payment?.payment_method || "---";

  const now = new Date().toLocaleString("vi-VN");

  const receiptBodyHtml = `
    <div class="receipt">
      <div class="header">
        <h1>Bãi đỗ xe Bách Khoa</h1>
        <p>Cảm ơn Quý Khách đã sử dụng dịch vụ!</p>
        <p class="subtitle">Hóa đơn thanh toán — Parking Receipt</p>
      </div>
      <div class="success-badge">Thanh toán thành công</div>
      <div class="body">
        <div class="row">
          <span class="label">Biển số xe</span>
          <span class="value">${session.license_plate || "---"}</span>
        </div>
        <div class="row">
          <span class="label">Loại xe</span>
          <span class="value">${vehicleLabel[session.vehicle_type] || session.vehicle_type || "---"}</span>
        </div>
        <div class="row">
          <span class="label">Giờ vào</span>
          <span class="value">${formatVN(session.time_in)}</span>
        </div>
        <div class="row">
          <span class="label">Giờ ra</span>
          <span class="value">${formatVN(session.time_out || new Date())}</span>
        </div>
        <div class="row">
          <span class="label">Thời gian gửi</span>
          <span class="value">${getDuration()}</span>
        </div>
        ${
          payment?.paid_at || session.paid_at
            ? `
        <div class="row">
          <span class="label">Thời gian TT</span>
          <span class="value">${formatVN(payment?.paid_at || session.paid_at)}</span>
        </div>`
            : ""
        }
        <div class="row">
          <span class="label">Phương thức</span>
          <span class="value">${method}</span>
        </div>
        ${
          payment?.payment_code
            ? `
        <div class="row">
          <span class="label">Mã GD</span>
          <span class="value">${payment.payment_code}</span>
        </div>`
            : ""
        }
      </div>
      <div class="total-box">
        <span class="total-label">Tổng tiền:</span>
        <span class="total-amount">${formatCurrency(payment?.amount || session.amount)}</span>
      </div>
      <div class="footer">
        <p class="thank-you">Cảm ơn Quý Khách! Hẹn gặp lại!</p>
        <p class="print-time">In lúc: ${now}</p>
      </div>
    </div>`;

  // Tạo div ẩn để render HTML → PDF
  const container = document.createElement("div");
  container.style.cssText =
    "position:fixed;left:-9999px;top:0;width:300px;background:white;";
  container.innerHTML = `<style>
    *{margin:0;padding:0;box-sizing:border-box;}
    body,div{font-family:Arial,sans-serif;}
    .receipt{background:#fff;width:300px;}
    .header{background:linear-gradient(135deg,#1d4ed8,#2563eb);color:white;text-align:center;padding:16px 14px 12px;}
    .header h1{font-size:17px;font-weight:700;letter-spacing:1px;margin-bottom:3px;}
    .header p{font-size:11px;opacity:0.85;}
    .header .subtitle{font-size:9.5px;opacity:0.7;margin-top:3px;}
    .success-badge{background:#dcfce7;color:#15803d;text-align:center;padding:9px;font-size:12.5px;font-weight:700;}
    .body{padding:12px 14px 6px;}
    .row{display:flex;justify-content:space-between;align-items:flex-start;padding:5px 0;border-bottom:1px dashed #e5e7eb;font-size:12px;gap:8px;}
    .row:last-child{border-bottom:none;}
    .label{color:#6b7280;flex-shrink:0;}
    .value{font-weight:600;color:#111827;text-align:right;}
    .total-box{background:#f0fdf4;border-top:1.5px dashed #86efac;border-bottom:1.5px dashed #86efac;padding:10px 14px;margin:8px 0 0;display:flex;justify-content:space-between;align-items:center;}
    .total-label{font-size:12px;color:#374151;font-weight:600;}
    .total-amount{font-size:20px;font-weight:700;color:#16a34a;}
    .footer{text-align:center;padding:10px 14px 14px;}
    .thank-you{font-size:12px;font-weight:600;color:#374151;margin-bottom:3px;}
    .print-time{font-size:10px;color:#9ca3af;}
  </style>${receiptBodyHtml}`;
  document.body.appendChild(container);

  try {
    const canvas = await html2canvas(container.querySelector(".receipt"), {
      scale: 2,
      useCORS: true,
      backgroundColor: "#ffffff",
    });

    const imgData = canvas.toDataURL("image/png");
    const pdfWidth = 80; // mm - khổ receipt nhiệt
    const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: [pdfWidth, pdfHeight],
    });
    pdf.addImage(imgData, "PNG", 0, 0, pdfWidth, pdfHeight);

    const filename = `hoadon-${session.license_plate || "xe"}-${Date.now()}.pdf`;
    pdf.save(filename);
  } finally {
    document.body.removeChild(container);
  }
};
