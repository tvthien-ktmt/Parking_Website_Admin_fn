const axios = require("axios");
const sepayConfig = require("../config/sepay");
const Payment = require("../models/Payment");
const ParkingSession = require("../models/ParkingSession.model");

/**
 * SePay Service - Xử lý thanh toán qua ngân hàng
 * API Docs: https://my.sepay.vn/userapi/
 */
class SepayService {
  /**
   * [1] Tạo mã QR thanh toán
   */
  async createPaymentQR(sessionId, amount, description = "") {
    try {
      const paymentCode = sepayConfig.generatePaymentCode(sessionId);

      // Tạo nội dung chuyển khoản
      const content = `${paymentCode} ${description}`.trim();

      // URL tạo QR code (SePay sử dụng VietQR API)
      const qrUrl = this.generateQRCodeURL({
        accountNumber: sepayConfig.accountNumber,
        accountName: sepayConfig.accountName,
        bankCode: sepayConfig.bankCode,
        amount: amount,
        content: content,
      });

      return {
        success: true,
        qrCodeUrl: qrUrl,
        paymentCode: paymentCode,
        accountNumber: sepayConfig.accountNumber,
        accountName: sepayConfig.accountName,
        bankCode: sepayConfig.bankCode,
        amount: amount,
        content: content,
      };
    } catch (error) {
      console.error("❌ [SePay] Create QR Error:", error);
      return {
        success: false,
        message: "Không thể tạo mã QR thanh toán",
        error: error.message,
      };
    }
  }

  /**
   * [2] Tạo URL QR code theo chuẩn VietQR
   * https://api.vietqr.io/image/{bank_code}-{account_number}-{template}.jpg?amount={amount}&addInfo={content}
   */
  generateQRCodeURL({ accountNumber, accountName, bankCode, amount, content }) {
    const template = sepayConfig.template || "compact2";
    const encodedContent = encodeURIComponent(content);
    const encodedName = encodeURIComponent(accountName);

    return `https://img.vietqr.io/image/${bankCode}-${accountNumber}-${template}.jpg?amount=${amount}&addInfo=${encodedContent}&accountName=${encodedName}`;
  }

  /**
   * [3] Kiểm tra giao dịch qua SePay API
   * Gọi request đến SePay để lấy danh sách giao dịch gần đây
   */
  async checkTransaction(paymentCode, amount) {
    try {
      if (!sepayConfig.apiKey) {
        throw new Error("SEPAY_API_KEY chưa được cấu hình");
      }

      // Gọi request đến SePay API
      console.log(
        `🔍 [SePay] Checking transactions for ${paymentCode}, amount: ${amount}`,
      );
      const response = await axios.get(`${sepayConfig.apiUrl}/transactions`, {
        headers: {
          Authorization: `Bearer ${sepayConfig.apiKey}`,
          "Content-Type": "application/json",
        },
        params: {
          account_number: sepayConfig.accountNumber,
          limit: 50, // Lấy 50 giao dịch gần nhất
        },
      });

      console.log(
        `📦 [SePay] API returned ${response.data?.transactions?.length || 0} transactions (status: ${response.status})`,
      );

      if (response.data && response.data.transactions) {
        // Tìm giao dịch khớp với payment_code và số tiền
        const transaction = response.data.transactions.find((tx) => {
          const txContent = (tx.transaction_content || "").toUpperCase();
          const txAmount = parseFloat(tx.amount_in || 0);

          return (
            txContent.includes(paymentCode.toUpperCase()) &&
            Math.abs(txAmount - parseFloat(amount)) < 1000
          ); // Sai số < 1000 VND
        });

        if (transaction) {
          console.log(
            `✅ [SePay] Found matching transaction: ${transaction.id}`,
          );
          return {
            success: true,
            found: true,
            transaction: {
              id: transaction.id,
              amount: transaction.amount_in,
              content: transaction.transaction_content,
              bankCode: transaction.gateway,
              transactionDate: transaction.transaction_date,
            },
          };
        }
      }

      return {
        success: true,
        found: false,
        message: "Chưa tìm thấy giao dịch",
      };
    } catch (error) {
      const status = error.response?.status;
      console.error(
        `❌ [SePay] Check Transaction Error: status=${status}, msg=${error.message}`,
      );
      // 501 = API không hỗ trợ trên plan hiện tại → coi là chưa có GD
      if (status === 501 || status === 404 || status === 403) {
        return {
          success: true,
          found: false,
          message: `API trả về ${status} - không hỗ trợ polling, chờ webhook`,
        };
      }
      return {
        success: false,
        found: false,
        message: "Lỗi kiểm tra giao dịch",
        error: error.message,
      };
    }
  }

  /**
   * [4] Xử lý webhook từ SePay khi có giao dịch mới
   * SePay gửi: { id, gateway, transactionDate, accountNumber, code, content, transferType, transferAmount, accumulated, subAccount, referenceCode, description }
   */
  async handleWebhook(webhookData) {
    try {
      // SePay dùng 'content' & 'transferAmount', normalize để hỗ trợ cả 2 format
      const transactionContent =
        webhookData.content || webhookData.transaction_content || "";
      const amountIn = parseFloat(
        webhookData.transferAmount || webhookData.amount_in || 0,
      );
      const transactionId = webhookData.id;

      console.log(
        `📋 [SePay] Webhook data parsed: content="${transactionContent}", amount=${amountIn}, txId=${transactionId}`,
      );

      // Trích xuất mã thanh toán từ nội dung
      const paymentCodeMatch = transactionContent.match(/PARKING(\d+)/i);
      if (!paymentCodeMatch) {
        return {
          success: false,
          message: "Không tìm thấy mã thanh toán trong nội dung",
        };
      }

      const paymentCode = paymentCodeMatch[0];

      // Tìm payment record (cả pending và expired, vì user có thể chuyển khoản muộn)
      const { Op } = require("sequelize");
      const payment = await Payment.findOne({
        where: {
          payment_code: paymentCode,
          status: { [Op.in]: ["pending", "expired"] },
        },
      });

      if (!payment) {
        return {
          success: false,
          message: "Không tìm thấy thanh toán",
        };
      }

      // Kiểm tra số tiền
      const expectedAmount = parseFloat(payment.amount);
      const receivedAmount = amountIn;

      console.log(
        `💰 [SePay] Amount check: received=${receivedAmount}, expected=${expectedAmount}`,
      );

      if (Math.abs(receivedAmount - expectedAmount) > 1000) {
        return {
          success: false,
          message: `Số tiền không khớp: ${receivedAmount} != ${expectedAmount}`,
        };
      }

      // Cập nhật trạng thái thanh toán
      await payment.update({
        status: "paid",
        transaction_id: transactionId,
        paid_at: new Date(),
        metadata: webhookData,
      });

      // Cập nhật parking session
      const session = await ParkingSession.findByPk(payment.session_id);
      if (session) {
        await session.update({
          status: "PAID",
          payment_status: "paid",
        });
      }

      console.log(
        `✅ [SePay] Thanh toán thành công: ${paymentCode} - ${receivedAmount} VND`,
      );

      return {
        success: true,
        message: "Thanh toán thành công",
        payment: payment,
      };
    } catch (error) {
      console.error("❌ [SePay] Webhook Error:", error);
      return {
        success: false,
        message: "Lỗi xử lý webhook",
        error: error.message,
      };
    }
  }

  /**
   * [5] Kiểm tra trạng thái thanh toán (polling)
   */
  async checkPaymentStatus(paymentCode) {
    try {
      const payment = await Payment.findOne({
        where: { payment_code: paymentCode },
        include: [
          {
            model: ParkingSession,
            as: "session",
          },
        ],
      });

      if (!payment) {
        return {
          success: false,
          message: "Không tìm thấy thanh toán",
        };
      }

      // Kiểm tra hết hạn
      if (payment.expired_at && new Date() > new Date(payment.expired_at)) {
        if (payment.status === "pending") {
          await payment.update({ status: "expired" });
        }
        return {
          success: false,
          status: "expired",
          message: "Thanh toán đã hết hạn",
        };
      }

      return {
        success: true,
        status: payment.status,
        payment: payment,
      };
    } catch (error) {
      console.error("❌ [SePay] Check Status Error:", error);
      return {
        success: false,
        message: "Lỗi kiểm tra trạng thái",
        error: error.message,
      };
    }
  }
}

module.exports = new SepayService();
