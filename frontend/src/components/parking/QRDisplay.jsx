import React from "react";

/**
 * QRDisplay - hiển thị mã QR VietQR của SePay
 * Nhận vào `url` (URL ảnh VietQR từ backend) hoặc `data` (chuỗi string)
 */
const QRDisplay = ({
  url,
  data,
  size = 200,
  showLogo = true,
  paymentInfo = null,
}) => {
  const src = url || null;

  return (
    <div className="inline-flex flex-col items-center gap-3">
      {src ? (
        <img
          src={src}
          alt="Mã QR thanh toán SePay"
          width={size}
          height={size}
          className="rounded-xl border border-slate-200 shadow"
          style={{ width: size, height: size, objectFit: "contain" }}
        />
      ) : (
        <div
          className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-slate-400 text-sm"
          style={{ width: size, height: size }}
        >
          Đang tạo mã QR...
        </div>
      )}

      {showLogo && (
        <div className="text-center">
          <p className="text-xs font-semibold text-blue-600">SePay • VietQR</p>
          <p className="text-xs text-slate-500">Đưa điện thoại lên quét</p>
        </div>
      )}

      {paymentInfo && (
        <div className="w-full rounded-lg bg-blue-50 border border-blue-100 p-3 text-xs space-y-1">
          <div className="flex justify-between">
            <span className="text-slate-500">Ngân hàng:</span>
            <span className="font-semibold text-slate-800">
              {paymentInfo.bankCode}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Số tài khoản:</span>
            <span className="font-semibold text-slate-800">
              {paymentInfo.accountNumber}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Chủ TK:</span>
            <span className="font-semibold text-slate-800">
              {paymentInfo.accountName}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Nội dung:</span>
            <span className="font-semibold text-blue-700">
              {paymentInfo.paymentCode}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Số tiền:</span>
            <span className="font-bold text-green-700 text-sm">
              {new Intl.NumberFormat("vi-VN").format(paymentInfo.amount)}đ
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

export default QRDisplay;
