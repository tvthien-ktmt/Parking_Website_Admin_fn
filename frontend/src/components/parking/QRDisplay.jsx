import React from "react";

/**
 * QRDisplay - hiển thị mã QR VietQR của SePay
 */
const QRDisplay = ({
  url,
  size = 280,
  showLogo = true,
}) => {
  const src = url || null;

  return (
    <div className="inline-flex flex-col items-center gap-2">
      {src ? (
        <img
          src={src}
          alt="Mã QR thanh toán SePay"
          width={size}
          height={size}
          className="rounded-xl border-2 border-blue-200 shadow-lg"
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
    </div>
  );
};

export default QRDisplay;
