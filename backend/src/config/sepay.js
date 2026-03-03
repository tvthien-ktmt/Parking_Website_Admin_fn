require("dotenv").config();

module.exports = {
  apiUrl: process.env.SEPAY_API_URL || "https://my.sepay.vn/userapi",
  accountNumber: process.env.SEPAY_ACCOUNT_NUMBER,
  accountName: process.env.SEPAY_ACCOUNT_NAME,
  bankCode: process.env.SEPAY_BANK_CODE || "MBBank",
  apiKey: process.env.SEPAY_API_KEY,
  template: process.env.SEPAY_TEMPLATE || "compact2",

  // Payment settings
  timeout: parseInt(process.env.PAYMENT_TIMEOUT) || 600000, // 10 minutes
  checkInterval: parseInt(process.env.PAYMENT_CHECK_INTERVAL) || 5000, // 5 seconds

  // Generate unique payment code
  generatePaymentCode: (sessionId) => {
    return `PARKING${sessionId}`;
  },

  // QR code settings
  qrCodeSize: 400,
};
