import React, { useState, useEffect, useRef } from "react";
import { useParkingData } from "@/hooks/useParkingData";
import { useWebSocket } from "@/hooks/useWebSocket";
import ParkingList from "@/components/parking/ParkingList";
import Modal from "@/components/common/Modal";
import QRDisplay from "@/components/parking/QRDisplay";
import Loading from "@/components/common/Loading";
import {
  formatTime,
  formatCurrency,
  calculateDuration,
  calculateParkingFee,
  getVehicleTypeDisplay,
} from "@/utils/formatters";
import { validatePlateNumber, validateVehicleType } from "@/utils/validators";
import { VEHICLE_TYPES, MAX_RECORDS } from "@/utils/constants";
import paymentService from "@/services/paymentService";
import parkingService from "@/services/parkingService";
import { exportInvoicePDF } from "@/utils/invoicePDF";

const PAYMENT_TIMEOUT_SECONDS = 300; // 5 phút

const ActiveParking = () => {
  const {
    activeSessions,
    isLoading,
    addSession,
    updateSession,
    refreshData,
    handleAIEvent,
  } = useParkingData();

  // WebSocket for real-time updates
  useWebSocket(
    (data) => {
      console.log("ActiveParking received update:", data);
      if (data.type === "VEHICLE_ENTRY" || data.type === "VEHICLE_EXIT") {
        if (handleAIEvent) handleAIEvent(data);
      } else {
        refreshData();
      }
    },
    (data) => {
      // payment:success / payment:received tự động cập nhật modal
      console.log("Payment success WS:", data);
      const sessionId = data.session_id;
      setPaymentStatus((prev) => {
        if (prev !== "paid") {
          setCurrentSession((cur) => {
            const curId = cur?.id || cur?._id;
            if (curId && String(curId) === String(sessionId)) {
              stopPaymentPolling();
              stopTimer();
              // Lưu payment data để in hóa đơn
              setPaidPaymentData(data);
              setTimeout(() => setPaymentStatus("paid"), 0);
            }
            return cur;
          });
        }
        return prev;
      });
      refreshData();
    },
  );

  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [currentSession, setCurrentSession] = useState(null);
  const [qrData, setQrData] = useState(null); // dữ liệu QR từ backend
  const [isLoadingQR, setIsLoadingQR] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState("pending"); // pending | paid | expired
  const [paidPaymentData, setPaidPaymentData] = useState(null); // lưu payment data khi paid để in hóa đơn
  const pollingRef = useRef(null);
  const timerRef = useRef(null);
  const [timeLeft, setTimeLeft] = useState(PAYMENT_TIMEOUT_SECONDS); // giây còn lại

  // Add form state
  const [addFormData, setAddFormData] = useState({
    plate_number: "",
    vehicle_type: VEHICLE_TYPES.CAR,
  });
  const [addFormErrors, setAddFormErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Auto refresh every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      refreshData();
    }, 30000);

    return () => clearInterval(interval);
  }, [refreshData]);

  // Handle add form change
  const handleAddFormChange = (e) => {
    const { name, value } = e.target;
    setAddFormData((prev) => ({ ...prev, [name]: value }));
    // Clear error when user types
    if (addFormErrors[name]) {
      setAddFormErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  // Validate add form
  const validateAddForm = () => {
    const errors = {};

    const plateValidation = validatePlateNumber(addFormData.plate_number);
    if (!plateValidation.isValid) {
      errors.plate_number = plateValidation.message;
    }

    const typeValidation = validateVehicleType(addFormData.vehicle_type);
    if (!typeValidation.isValid) {
      errors.vehicle_type = typeValidation.message;
    }

    setAddFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Handle add vehicle submit
  const handleAddSubmit = async (e) => {
    e.preventDefault();

    if (!validateAddForm()) {
      return;
    }

    // Check max records limit
    if (activeSessions.length >= MAX_RECORDS) {
      alert(`Đã đạt giới hạn ${MAX_RECORDS} xe trong bãi!`);
      return;
    }

    // Check if vehicle already in parking
    const existing = activeSessions.find(
      (s) => s.license_plate === addFormData.plate_number.toUpperCase(),
    );
    if (existing) {
      setAddFormErrors({
        plate_number: "Xe này đang gửi trong bãi!",
      });
      return;
    }

    try {
      setIsSubmitting(true);

      const sessionData = {
        license_plate: addFormData.plate_number.toUpperCase(),
        vehicle_type: addFormData.vehicle_type,
      };

      const result = await addSession(sessionData);
      console.log("Add session result:", result);

      if (result.success) {
        setShowAddModal(false);
        setAddFormData({
          plate_number: "",
          vehicle_type: VEHICLE_TYPES.CAR,
        });
        setAddFormErrors({});
        // Refresh data to show new vehicle
        await refreshData();
      } else {
        alert(result.message);
      }
    } catch (error) {
      console.error("Add vehicle error:", error);
      alert("Có lỗi xảy ra khi thêm xe");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Mở lại QR cho xe đang WAIT_PAYMENT (không gọi checkout lại)
  const handleShowPaymentQR = async (session) => {
    setCurrentSession(session);
    setQrData(null);
    setPaymentStatus("pending");
    setPaidPaymentData(null);
    setTimeLeft(PAYMENT_TIMEOUT_SECONDS);
    setShowCheckoutModal(true);
    setIsLoadingQR(true);
    try {
      const payResult = await paymentService.createPayment(
        session.id || session._id,
      );
      if (payResult.success) {
        setQrData(payResult.data);
        startTimer();
        startPaymentPolling(payResult.data.payment_code);
      }
    } catch (err) {
      console.error("Show payment QR error:", err);
    } finally {
      setIsLoadingQR(false);
    }
  };

  // Handle checkout - gọi backend tính phí + tạo QR SePay
  const handleCheckout = async (session) => {
    setCurrentSession(session);
    setQrData(null);
    setPaymentStatus("pending");
    setPaidPaymentData(null);
    setTimeLeft(PAYMENT_TIMEOUT_SECONDS);
    setShowCheckoutModal(true);
    setIsLoadingQR(true);

    try {
      // Bước 1: checkout - backend tính phí, đổi status → WAIT_PAYMENT
      const checkoutResult = await parkingService.checkoutVehicle(
        session.id || session._id,
      );
      const sessionId = session.id || session._id;
      const updatedSession = checkoutResult.success
        ? checkoutResult.data
        : session;

      // Bước 2: tạo QR VietQR qua SePay
      const payResult = await paymentService.createPayment(sessionId);
      if (payResult.success) {
        setQrData(payResult.data);
        setCurrentSession(updatedSession);
        startTimer();
        startPaymentPolling(payResult.data.payment_code);
      } else {
        setCurrentSession(updatedSession);
      }
    } catch (err) {
      console.error("Checkout error:", err);
    } finally {
      setIsLoadingQR(false);
    }
  };

  // Bắt đầu đếm ngược 5 phút
  const startTimer = () => {
    stopTimer();
    setTimeLeft(PAYMENT_TIMEOUT_SECONDS);
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          stopTimer();
          stopPaymentPolling();
          setPaymentStatus((cur) => {
            if (cur === "pending") return "expired";
            return cur;
          });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  // Polling kiểm tra giao dịch đã được thanh toán chưa (CGV-style)
  const startPaymentPolling = (paymentCode) => {
    stopPaymentPolling();
    pollingRef.current = setInterval(async () => {
      try {
        // Bước 1: Gọi SePay API lấy 20 GD gần nhất và so khớp
        // Backend sẽ check DB trước (nếu đã paid → trả về luôn), không thì query SePay
        const verifyResult = await paymentService.verifyPayment(paymentCode);
        const verifyStatus =
          verifyResult.data?.status || verifyResult.data?.data?.status;

        console.log(`🔄 [Polling] ${paymentCode} → status=${verifyStatus}`);

        if (verifyStatus === "paid") {
          stopPaymentPolling();
          stopTimer();
          // Lưu payment data để nút "Xuất hóa đơn PDF" hoạt động
          const payData = verifyResult.data?.data || verifyResult.data?.payment;
          if (payData) setPaidPaymentData(payData);
          setPaymentStatus("paid");
          await refreshData();
        }
      } catch (e) {
        console.warn("[Polling] Error:", e.message);
      }
    }, 5000); // Gọi SePay API mỗi 5 giây
  };

  const stopPaymentPolling = () => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
  };

  // Dọn polling khi đóng modal
  const handleCloseCheckoutModal = () => {
    stopPaymentPolling();
    stopTimer();
    setShowCheckoutModal(false);
    setCurrentSession(null);
    setQrData(null);
    setPaymentStatus("pending");
    setPaidPaymentData(null);
    setTimeLeft(PAYMENT_TIMEOUT_SECONDS);
    // Luôn refresh lại data khi đóng modal để cập nhật danh sách
    refreshData();
  };

  // Handle confirm payment (thủ công - thu tiền mặt)
  const handleConfirmPayment = async () => {
    if (!currentSession) return;

    const rawAmount = qrData?.amount || currentSession?.amount || 0;
    const amount = Math.round(parseFloat(rawAmount)); // Chuẩn hóa thành số nguyên
    const plate = currentSession.license_plate || currentSession.plate_number;

    const input = window.prompt(
      `Thu tiền mặt xe ${plate}\nNhập số tiền đã thu (đúng ${new Intl.NumberFormat("vi-VN").format(amount)}đ) để xác nhận:`,
    );
    if (input === null) return; // bấm Cancel

    const inputAmount = parseInt(input.replace(/[^0-9]/g, ""), 10);
    if (isNaN(inputAmount) || inputAmount !== amount) {
      alert(
        `Số tiền không khớp!\nCần nhập đúng: ${new Intl.NumberFormat("vi-VN").format(amount)}\nBạn nhập: ${input}`,
      );
      return;
    }

    try {
      const sessionId =
        currentSession.id || currentSession._id || currentSession.data?.id;
      const result = await paymentService.confirmPayment(sessionId);

      if (result.success) {
        stopPaymentPolling();
        setShowCheckoutModal(false);
        setCurrentSession(null);
        setQrData(null);
        await refreshData();
      } else {
        alert(result.message);
      }
    } catch (error) {
      console.error("Confirm payment error:", error);
      alert("Có lỗi xảy ra khi xác nhận thanh toán");
    }
  };

  // Handle mark as unpaid
  const handleMarkUnpaid = async () => {
    if (!currentSession) return;

    const confirmed = window.confirm(
      `Xác nhận đánh dấu xe ${currentSession.plate_number} chưa thanh toán?`,
    );
    if (!confirmed) return;

    try {
      const timeOut = new Date().toISOString();
      const amount = calculateParkingFee(
        currentSession.vehicle_type,
        currentSession.time_in,
        timeOut,
      );

      const result = await updateSession(
        currentSession.id || currentSession._id,
        {
          status: "DEBT",
          time_out: timeOut,
          amount: amount,
        },
      );

      if (result.success) {
        setShowCheckoutModal(false);
        setCurrentSession(null);
      } else {
        alert(result.message);
      }
    } catch (error) {
      console.error("Mark unpaid error:", error);
      alert("Có lỗi xảy ra");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-card rounded-2xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 mb-2 flex items-center gap-2">
              Xe đang gửi
              <span className="px-3 py-1 rounded-full bg-blue-100 text-blue-700 text-sm">
                {activeSessions.length}
              </span>
            </h2>
            <p className="text-slate-600">Quản lý các xe đang gửi trong bãi</p>
          </div>

          <button
            onClick={() => setShowAddModal(true)}
            className="btn btn-primary inline-flex items-center gap-2"
          >
            Thêm xe vào
          </button>
        </div>
      </div>

      {/* Parking List */}
      <div className="glass-card rounded-2xl overflow-hidden">
        <ParkingList
          sessions={activeSessions}
          isLoading={isLoading}
          onCheckout={handleCheckout}
          onPayment={handleShowPaymentQR}
          emptyMessage="Không có xe đang gửi"
        />
      </div>

      {/* Add Vehicle Modal */}
      <Modal
        isOpen={showAddModal}
        onClose={() => !isSubmitting && setShowAddModal(false)}
        title="Thêm xe vào bãi"
      >
        <form onSubmit={handleAddSubmit} className="space-y-4">
          <div>
            <label htmlFor="plate_number" className="label">
              Biển số xe *
            </label>
            <input
              type="text"
              id="plate_number"
              name="plate_number"
              value={addFormData.plate_number}
              onChange={handleAddFormChange}
              className={`input uppercase ${addFormErrors.plate_number ? "input-error" : ""}`}
              placeholder="VD: 30A-12345"
              disabled={isSubmitting}
            />
            {addFormErrors.plate_number && (
              <p className="mt-1 text-sm text-red-600">
                {addFormErrors.plate_number}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="vehicle_type" className="label">
              Loại xe *
            </label>
            <select
              id="vehicle_type"
              name="vehicle_type"
              value={addFormData.vehicle_type}
              onChange={handleAddFormChange}
              className={`input ${addFormErrors.vehicle_type ? "input-error" : ""}`}
              disabled={isSubmitting}
            >
              <option value={VEHICLE_TYPES.CAR}>Ô tô</option>
              <option value={VEHICLE_TYPES.MOTORBIKE}>Xe máy</option>
              <option value={VEHICLE_TYPES.BICYCLE}>Xe đạp</option>
            </select>
            {addFormErrors.vehicle_type && (
              <p className="mt-1 text-sm text-red-600">
                {addFormErrors.vehicle_type}
              </p>
            )}
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={() => setShowAddModal(false)}
              disabled={isSubmitting}
              className="flex-1 btn btn-outline"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 btn btn-primary"
            >
              {isSubmitting ? "Đang xử lý..." : "Xác nhận"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Checkout Modal */}
      {currentSession && (
        <Modal
          isOpen={showCheckoutModal}
          onClose={handleCloseCheckoutModal}
          title="Thanh toán"
        >
          <div className="space-y-4">
            {/* ===== TRẠNG THÁI: THANH TOÁN THÀNH CÔNG ===== */}
            {paymentStatus === "paid" ? (
              <div className="text-center py-4">
                <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <span className="text-4xl text-green-600">✓</span>
                </div>
                <p className="text-2xl font-bold text-green-600 mb-1">
                  Giao dịch thành công!
                </p>
                <p className="text-slate-500 text-sm mb-4">
                  Đã nhận được thanh toán từ ngân hàng
                </p>

                {/* Tóm tắt thông tin */}
                <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-left space-y-2 mb-4">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Biển số:</span>
                    <span className="font-bold text-slate-900">
                      {currentSession?.license_plate}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Loại xe:</span>
                    <span className="font-medium text-slate-900">
                      {getVehicleTypeDisplay(currentSession?.vehicle_type)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Giờ vào:</span>
                    <span className="font-medium text-slate-900">
                      {formatTime(currentSession?.time_in)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Giờ ra:</span>
                    <span className="font-medium text-slate-900">
                      {formatTime(currentSession?.time_out || new Date())}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Thời gian gửi:</span>
                    <span className="font-medium text-blue-700">
                      {calculateDuration(
                        currentSession?.time_in,
                        currentSession?.time_out || new Date()
                      )}
                    </span>
                  </div>
                  <div className="border-t border-green-200 pt-2 flex justify-between">
                    <span className="font-semibold text-slate-900">Số tiền:</span>
                    <span className="font-bold text-green-700 text-lg">
                      {formatCurrency(qrData?.amount || currentSession?.amount || 0)}
                    </span>
                  </div>
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={() =>
                      exportInvoicePDF(
                        {
                          ...currentSession,
                          time_out: currentSession?.time_out || new Date().toISOString(),
                        },
                        {
                          ...qrData,
                          ...paidPaymentData,
                          paid_at: paidPaymentData?.paid_at || new Date().toISOString(),
                          payment_method: "sepay",
                        }
                      )
                    }
                    className="flex-1 btn btn-primary"
                  >
                    Xuất hóa đơn PDF
                  </button>
                  <button
                    onClick={handleCloseCheckoutModal}
                    className="flex-1 btn btn-outline"
                  >
                    Đóng
                  </button>
                </div>
              </div>

            ) : paymentStatus === "expired" ? (
              /* ===== TRẠNG THÁI: QUÁ THỜI GIAN ===== */
              <div className="text-center py-4">
                <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <span className="text-4xl text-red-500">!</span>
                </div>
                <p className="text-xl font-bold text-red-600 mb-2">
                  Quá thời gian giao dịch!
                </p>
                <p className="text-slate-500 text-sm mb-6">
                  Mã QR đã hết hạn sau 5 phút. Vui lòng tạo lại hoặc thu tiền mặt.
                </p>
                <div className="flex gap-3">
                  <button
                    onClick={() => {
                      setPaymentStatus("pending");
                      setQrData(null);
                      setTimeLeft(PAYMENT_TIMEOUT_SECONDS);
                      handleShowPaymentQR(currentSession);
                    }}
                    className="flex-1 btn btn-primary"
                  >
                    Tạo lại QR
                  </button>
                  <button
                    onClick={handleConfirmPayment}
                    className="flex-1 btn btn-success"
                  >
                    Thu tiền mặt
                  </button>
                </div>
                <button
                  onClick={handleMarkUnpaid}
                  className="w-full text-sm text-red-600 hover:text-red-700 transition-colors py-2 mt-2"
                >
                  Đánh dấu không thanh toán (nợ)
                </button>
              </div>

            ) : (
              /* ===== TRẠNG THÁI: ĐANG CHỜ THANH TOÁN ===== */
              <>
                <p className="text-slate-600">
                  Biển số:{" "}
                  <span className="font-semibold text-slate-900">
                    {currentSession?.license_plate ||
                      currentSession?.plate_number}
                  </span>
                </p>

                <div className="bg-slate-100 rounded-xl p-4 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Loại xe:</span>
                    <span className="text-slate-900 font-medium">
                      {getVehicleTypeDisplay(currentSession?.vehicle_type)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Giờ vào:</span>
                    <span className="text-slate-900 font-medium">
                      {formatTime(currentSession?.time_in)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Giờ ra:</span>
                    <span className="text-slate-900 font-medium">
                      {formatTime(currentSession?.time_out || new Date())}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Thời gian gửi:</span>
                    <span className="text-blue-700 font-medium">
                      {calculateDuration(
                        currentSession?.time_in,
                        currentSession?.time_out || new Date()
                      )}
                    </span>
                  </div>
                  <div className="border-t border-slate-300 my-3"></div>
                  <div className="flex justify-between">
                    <span className="text-lg font-semibold text-slate-900">
                      Tổng tiền:
                    </span>
                    <span className="text-2xl font-bold text-cyan-600">
                      {formatCurrency(
                        qrData?.amount || currentSession?.amount || 0,
                      )}
                    </span>
                  </div>
                </div>

                {/* Đếm ngược 5 phút */}
                {!isLoadingQR && qrData && (
                  <div className="space-y-1">
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-500">Thời gian còn lại:</span>
                      <span
                        className={`font-bold tabular-nums ${
                          timeLeft <= 60
                            ? "text-red-600"
                            : timeLeft <= 120
                            ? "text-orange-500"
                            : "text-green-600"
                        }`}
                      >
                        {String(Math.floor(timeLeft / 60)).padStart(2, "0")}:
                        {String(timeLeft % 60).padStart(2, "0")}
                      </span>
                    </div>
                    <div className="w-full bg-slate-200 rounded-full h-2">
                      <div
                        className={`h-2 rounded-full transition-all duration-1000 ${
                          timeLeft <= 60
                            ? "bg-red-500"
                            : timeLeft <= 120
                            ? "bg-orange-400"
                            : "bg-green-500"
                        }`}
                        style={{
                          width: `${(timeLeft / PAYMENT_TIMEOUT_SECONDS) * 100}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* QR SePay */}
                <div className="text-center">
                  {isLoadingQR ? (
                    <div className="py-6 text-slate-500 text-sm">
                      Đang tạo mã QR...
                    </div>
                  ) : (
                    <QRDisplay
                      url={qrData?.qr_code_url}
                      size={280}
                    />
                  )}
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={handleCloseCheckoutModal}
                    className="flex-1 btn btn-outline"
                  >
                    Đóng
                  </button>
                  <button
                    onClick={handleConfirmPayment}
                    className="flex-1 btn btn-success"
                  >
                    Thu tiền mặt
                  </button>
                </div>

                <button
                  onClick={handleMarkUnpaid}
                  className="w-full text-sm text-red-600 hover:text-red-700 transition-colors py-2"
                >
                  Đánh dấu không thanh toán (nợ)
                </button>
              </>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
};

export default ActiveParking;
