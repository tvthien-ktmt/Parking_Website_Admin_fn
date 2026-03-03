# Hướng dẫn tích hợp SePay

## 📋 Tổng quan

Hệ thống đã tích hợp **SePay** - dịch vụ thanh toán tự động qua ngân hàng. Khách hàng quét QR code hoặc chuyển khoản với nội dung cụ thể, hệ thống tự động xác nhận thanh toán.

---

## ✅ Đã hoàn thành

### Backend:

-  Config SePay (`backend/src/config/sepay.js`)
-  Payment Model (`backend/src/models/Payment.js`)
-  SePay Service (`backend/src/services/sepayService.js`)
-  Payment Controller & Routes (`backend/src/controllers/paymentController.js`)
-  Webhook handlers (`backend/src/routes/webhook.routes.js`)
-  Database migration (`backend/migrations/002_create_payments_table.sql`)

### Frontend:

- ✅ QR Payment Modal (`frontend/src/components/payment/QRPaymentModal.jsx`)
- ✅ Payment Service (`frontend/src/services/paymentService.js`)
- ✅ Integration với ParkingCard

---

## 🚀 Cách setup

### 1. Đăng ký SePay

1. Truy cập: https://my.sepay.vn/
2. Đăng ký tài khoản
3. Thêm tài khoản ngân hàng của bạn
4. Lấy **API Key** tại: https://my.sepay.vn/userapi/

### 2. Cấu hình Backend

**File: `backend/.env`**

```env
# SePay Configuration
SEPAY_API_URL=https://my.sepay.vn/userapi
SEPAY_ACCOUNT_NUMBER=0123456789          # Số tài khoản của bạn
SEPAY_ACCOUNT_NAME=NGUYEN VAN A          # Tên chủ tài khoản
SEPAY_BANK_CODE=MBBank                   # Mã ngân hàng (MBBank, VCB, TCB...)
SEPAY_API_KEY=your_api_key_here          # API Key từ SePay
SEPAY_TEMPLATE=compact2                  # Template QR code

# Payment Settings
PAYMENT_TIMEOUT=600000                   # 10 phút (milliseconds)
PAYMENT_CHECK_INTERVAL=5000              # Check mỗi 5 giây
```

**Danh sách mã ngân hàng:**

- `MBBank` - MB Bank
- `VCB` - Vietcombank
- `TCB` - Techcombank
- `VPBank` - VPBank
- `ACB` - ACB
- `Vietinbank` - Vietinbank
- `BIDV` - BIDV
- `Agribank` - Agribank

### 3. Chạy Database Migration

```bash
# Connect to MySQL
mysql -u root -p parking_db

# Run migration
SOURCE backend/migrations/002_create_payments_table.sql;

# Verify
DESCRIBE payments;
```

### 4. Cài đặt dependencies

```bash
cd backend
npm install axios  # Nếu chưa có
```

### 5. Start Backend

```bash
cd backend
npm run dev
```

---

## 🎯 Cách sử dụng

### Từ Frontend (Web Admin):

1. **Xe ra bãi** → Tính phí tự động
2. Click nút **"💳 Thanh toán QR"**
3. Hiển thị QR code + thông tin chuyển khoản
4. Khách hàng quét QR hoặc chuyển khoản thủ công
5. Hệ thống tự động kiểm tra mỗi 5 giây
6. Khi nhận được tiền → Tự động xác nhận ✓

### Flow tích hợp:

```
┌─────────────┐         ┌──────────────┐         ┌─────────────┐
│   Admin     │         │   Backend    │         │   SePay     │
│  (Frontend) │         │   (Server)   │         │   (Bank)    │
└─────────────┘         └──────────────┘         └─────────────┘
       │                        │                        │
       │  1. Click "Thanh toán QR"                     │
       │───────────────────────>│                        │
       │                        │                        │
       │  2. POST /api/payment/create                  │
       │                        │                        │
       │                        │  3. Generate QR Code   │
       │                        │───────────────────────>│
       │                        │                        │
       │  4. Return QR + Info   │                        │
       │<───────────────────────│                        │
       │                        │                        │
       │  5. Show QR Modal      │                        │
       │  (auto-check 5s)       │                        │
       │                        │                        │
       │  6. POST /api/payment/verify                  │
       │───────────────────────>│                        │
       │                        │                        │
       │                        │  7. Check transaction  │
       │                        │───────────────────────>│
       │                        │                        │
       │                        │  8. Transaction found  │
       │                        │<───────────────────────│
       │                        │                        │
       │  9. Payment Success!   │                        │
       │<───────────────────────│                        │
       │                        │                        │
       │  10. Show success ✓    │                        │
```

---

## 📡 API Endpoints

### Payment Routes (`/api/payment/*`)

#### 1. Tạo thanh toán

```http
POST /api/payment/create
Content-Type: application/json

{
  "session_id": 123
}
```

**Response:**

```json
{
  "success": true,
  "data": {
    "payment_id": 1,
    "payment_code": "PARKING123",
    "amount": 15000,
    "qr_code_url": "https://img.vietqr.io/image/...",
    "account_number": "0123456789",
    "bank_code": "MBBank",
    "account_name": "NGUYEN VAN A",
    "expired_at": "2024-02-14T10:10:00.000Z",
    "status": "pending"
  }
}
```

#### 2. Kiểm tra trạng thái

```http
GET /api/payment/status/PARKING123
```

#### 3. Xác minh thanh toán

```http
POST /api/payment/verify
Content-Type: application/json

{
  "payment_code": "PARKING123"
}
```

#### 4. Danh sách thanh toán

```http
GET /api/payment/list?status=pending&limit=50
```

### Webhook Routes (`/api/webhook/*`)

#### SePay Callback

```http
POST /api/webhook/sepay
Content-Type: application/json

{
  "id": "TXN123456",
  "transaction_content": "PARKING123 Phi gui xe",
  "amount_in": 15000,
  "transaction_date": "2024-02-14 10:05:00",
  "gateway": "MBBank"
}
```

---

## 🔧 Cấu hình Webhook (SePay)

1. Đăng nhập SePay: https://my.sepay.vn/
2. Vào **Cài đặt** → **Webhook**
3. Nhập URL: `https://your-domain.com/api/webhook/sepay`
4. Chọn sự kiện: **Giao dịch mới**
5. Lưu lại

**Note:** Nếu đang dev local, dùng **ngrok** để expose:

```bash
ngrok http 5000
# Copy HTTPS URL: https://abc123.ngrok.io
# Webhook URL: https://abc123.ngrok.io/api/webhook/sepay
```

---

## 🧪 Test thanh toán

### Test manual (không cần SePay thật):

```bash
# 1. Tạo thanh toán
curl -X POST http://localhost:5000/api/payment/create \
  -H "Content-Type: application/json" \
  -d '{"session_id": 1}'

# 2. Giả lập đã chuyển khoản (webhook)
curl -X POST http://localhost:5000/api/webhook/sepay \
  -H "Content-Type: application/json" \
  -d '{
    "id": "TEST123",
    "transaction_content": "PARKING1 Phi gui xe",
    "amount_in": 15000,
    "transaction_date": "2024-02-14 10:00:00",
    "gateway": "MBBank"
  }'

# 3. Kiểm tra trạng thái
curl http://localhost:5000/api/payment/status/PARKING1
```

---

## 💡 Lưu ý quan trọng

### 1. Nội dung chuyển khoản

- Format: `PARKING{session_id}` + mô tả (tùy chọn)
- VD: `PARKING123 Phi gui xe 30A12345`
- **BẮT BUỘC** phải có `PARKING123` để hệ thống nhận diện

### 2. Số tiền

- Sai số cho phép: ±1000 VND
- VD: Phí 15000, khách chuyển 15500 → Vẫn OK

### 3. QR Code

- Sử dụng VietQR API (miễn phí)
- QR code có thời hạn: 10 phút (mặc định)
- Hết hạn → Tạo mã mới

### 4. Auto-check

- Frontend tự động check mỗi 5 giây
- Backend gọi SePay API để verify
- Webhook (nếu có) → Realtime instant

### 5. Security

- Webhook nên verify signature (đã comment trong code)
- API Key giữ bí mật trong `.env`
- Không commit `.env` lên git

---

## 🐛 Troubleshooting

### QR code không hiện

- Check `SEPAY_ACCOUNT_NUMBER` đúng chưa
- Check `SEPAY_BANK_CODE` (phải viết hoa đúng)
- Test URL QR trực tiếp: `https://img.vietqr.io/image/MBBank-0123456789-compact2.jpg?amount=15000`

### Không nhận được webhook

- Check URL webhook đã cấu hình trên SePay
- Check firewall/CORS
- Dùng ngrok nếu dev local
- Test webhook: `POST /api/webhook/test`

### Thanh toán không tự động xác nhận

- Check `SEPAY_API_KEY` đúng chưa
- Check SePay có bật API không
- Check nội dung CK có chứa `PARKING123` không
- Xem logs: `console.log` trong `sepayService.js`

### Database lỗi

- Check đã chạy migration chưa
- Check foreign key `session_id` tồn tại
- Check table `payments` có đầy đủ columns

---

## 📚 Tài liệu tham khảo

- SePay Docs: https://docs.sepay.vn/
- VietQR API: https://vietqr.io/
- SePay Dashboard: https://my.sepay.vn/

---

## 🎁 Bonus: Frontend Modal

Component `QRPaymentModal` đã tích hợp:

- ✅ QR code display
- ✅ Thông tin chuyển khoản
- ✅ Countdown timer (10 phút)
- ✅ Auto-check payment (5 giây)
- ✅ Copy to clipboard
- ✅ Success/expired states
- ✅ Responsive design

**Cách dùng:**

```jsx
import QRPaymentModal from "@/components/payment/QRPaymentModal";

const [showQR, setShowQR] = useState(false);
const [paymentData, setPaymentData] = useState(null);

// Khi click "Thanh toán QR"
const handlePayment = async (session) => {
  const result = await paymentService.createPayment(session.id);
  if (result.success) {
    setPaymentData(result.data.data);
    setShowQR(true);
  }
};

// Render modal
{
  showQR && (
    <QRPaymentModal
      session={session}
      paymentData={paymentData}
      onClose={() => setShowQR(false)}
      onPaymentSuccess={(payment) => {
        console.log("Thanh toán thành công!", payment);
        refreshData();
      }}
    />
  );
}
```

---

**✅ Tích hợp SePay hoàn tất!** 🎉

Giờ hệ thống có thể nhận thanh toán tự động qua chuyển khoản ngân hàng. 💰
