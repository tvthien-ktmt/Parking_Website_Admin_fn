# 🚗 Hệ Thống Người Dùng - Đỗ Xe Thông Minh

## 📋 Tổng Quan

Hệ thống cho phép người dùng cuối:

1. **Đăng ký xe** - Quản lý phương tiện cá nhân
2. **Đặt lịch trước** - Booking chỗ đỗ và thanh toán
3. **Thanh toán nợ** - Xem và thanh toán các khoản nợ cước

---

## 🚀 Cài Đặt & Chạy

### Backend

```bash
cd backend

# Cài đặt dependencies
npm install

# Chạy migration để tạo bảng users
npm run migrate

# Khởi động server
npm run dev
```

### Frontend

```bash
cd frontend

# Cài đặt dependencies
npm install

# Khởi động dev server
npm run dev
```

---

## 📡 API Endpoints

### Authentication

#### Đăng ký

```http
POST /api/user/register
Content-Type: application/json

{
  "phone": "0912345678",
  "password": "password123",
  "fullName": "Nguyễn Văn A",
  "email": "email@example.com"
}
```

#### Đăng nhập

```http
POST /api/user/login
Content-Type: application/json

{
  "phone": "0912345678",
  "password": "password123"
}
```

**Response:**

```json
{
  "success": true,
  "data": {
    "token": "jwt_token_here",
    "user": {
      "id": 1,
      "phone": "0912345678",
      "fullName": "Nguyễn Văn A",
      "email": "email@example.com"
    }
  }
}
```

### Vehicle Management

#### Đăng ký xe

```http
POST /api/user/vehicles
Authorization: Bearer {token}
Content-Type: application/json

{
  "licensePlate": "30A12345",
  "vehicleType": "motorbike",
  "isDefault": true
}
```

**Vehicle Types:**

- `motorbike` - Xe máy
- `car` - Ô tô
- `truck` - Xe tải

#### Lấy danh sách xe

```http
GET /api/user/vehicles
Authorization: Bearer {token}
```

#### Xóa xe

```http
DELETE /api/user/vehicles/:id
Authorization: Bearer {token}
```

### Booking

#### Tạo booking

```http
POST /api/user/bookings
Authorization: Bearer {token}
Content-Type: application/json

{
  "vehicleId": 1,
  "startTime": "2026-02-16T08:00:00",
  "endTime": "2026-02-16T18:00:00",
  "paymentMethod": "online"
}
```

**Payment Methods:**

- `online` - Thanh toán ngay qua QR
- `counter` - Thanh toán tại quầy

#### Lấy danh sách booking

```http
GET /api/user/bookings
Authorization: Bearer {token}
```

#### Hủy booking

```http
PATCH /api/user/bookings/:id/cancel
Authorization: Bearer {token}
```

### Payment

#### Thanh toán booking

```http
POST /api/user/payments/booking
Authorization: Bearer {token}
Content-Type: application/json

{
  "bookingId": 1,
  "paymentMethod": "online",
  "transactionId": "TXN123456"
}
```

#### Tạo QR thanh toán booking

```http
GET /api/user/payments/booking/:bookingId/qr
Authorization: Bearer {token}
```

#### Lấy danh sách nợ

```http
GET /api/user/debts
Authorization: Bearer {token}
```

#### Thanh toán nợ

```http
POST /api/user/payments/debt
Authorization: Bearer {token}
Content-Type: application/json

{
  "sessionId": 1,
  "amount": 50000,
  "paymentMethod": "qr",
  "transactionId": "TXN123456"
}
```

#### Tạo QR thanh toán nợ

```http
GET /api/user/payments/debt/:sessionId/qr
Authorization: Bearer {token}
```

---

## 🎯 Quy Trình Sử Dụng

### 1. Đăng ký tài khoản

1. Truy cập `/user/login`
2. Chọn "Đăng ký"
3. Nhập thông tin:
   - Số điện thoại (bắt buộc)
   - Mật khẩu (tối thiểu 6 ký tự)
   - Họ tên (bắt buộc)
   - Email (tùy chọn)
4. Nhấn "Đăng ký"

### 2. Đăng ký xe

1. Sau khi đăng nhập, vào `/user/vehicles`
2. Nhấn "Đăng ký xe mới"
3. Nhập:
   - **Biển số xe**: Ví dụ 30A12345
   - **Loại xe**: Xe máy/Ô tô/Xe tải
   - **Xe mặc định**: Tick nếu muốn đặt làm mặc định
4. Nhấn "Đăng ký"

### 3. Đặt lịch trước

1. Vào `/user/booking`
2. Điền form booking:
   - **Chọn xe**: Chọn từ danh sách xe đã đăng ký
   - **Thời gian bắt đầu**: Phải sau thời điểm hiện tại
   - **Thời gian kết thúc**: Sau thời gian bắt đầu
   - **Phương thức thanh toán**:
     - ✅ **Thanh toán ngay**: Quét QR để thanh toán ngay
     - ✅ **Thanh toán tại quầy**: Trả tiền khi đến bãi
3. Xem phí dự kiến
4. Nhấn "Xác nhận đặt lịch"

#### Nếu chọn thanh toán ngay:

5. Quét mã QR xuất hiện
6. Chuyển khoản với đúng nội dung
7. Nhấn "Xác nhận đã thanh toán"

### 4. Thanh toán nợ

1. Vào `/user/debts`
2. Xem danh sách các phiên đỗ xe chưa thanh toán
3. Với mỗi khoản nợ:
   - Xem thông tin chi tiết (thời gian, phí)
   - Nhấn "Thanh toán ngay"
4. Quét QR và chuyển khoản
5. Nhấn "Xác nhận đã thanh toán"

---

## 💰 Bảng Giá

### Xe Máy

- **Giờ đầu**: 5,000đ
- **Mỗi giờ tiếp**: 5,000đ
- **Gửi ngày** (>12h): 30,000đ

### Ô Tô

- **Giờ đầu**: 10,000đ
- **Mỗi giờ tiếp**: 10,000đ
- **Gửi ngày** (>12h): 50,000đ

### Xe Tải

- **Giờ đầu**: 20,000đ
- **Mỗi giờ tiếp**: 20,000đ
- **Gửi ngày** (>12h): 100,000đ

---

## 🔒 Bảo Mật

- Mật khẩu được hash bằng `bcrypt`
- Authentication sử dụng JWT Token
- Token hết hạn sau 7 ngày
- Mỗi user chỉ có thể xem/quản lý xe và booking của mình

---

## ⚠️ Lưu Ý

### Đăng ký xe

- Biển số phải đúng định dạng: `30A12345`
- Không thể đăng ký trùng biển số

### Đặt lịch

- Không thể đặt trùng thời gian cho cùng 1 xe
- Chỉ có thể hủy booking trước 1 giờ
- Booking pending có thể hủy, active/completed không thể hủy

### Thanh toán

- Mã QR thanh toán có hiệu lực 15 phút
- Nội dung chuyển khoản phải chính xác
- Thanh toán online sẽ được verify tự động (nếu tích hợp SePay)

---

## 🛠️ Troubleshooting

### Không thể đăng ký

- Kiểm tra số điện thoại đã được đăng ký chưa
- Mật khẩu phải ít nhất 6 ký tự

### Không thể đăng ký xe

- Biển số đã tồn tại
- Format biển số không đúng

### Không thể đặt lịch

- Xe đã có booking trong khoảng thời gian đó
- Thời gian không hợp lệ
- Chưa đăng ký xe nào

### Không thấy nợ

- Nợ chỉ xuất hiện khi có parking_session với status = 'debt'
- Phải link xe trong user_vehicles với parking_sessions.license_plate

---

## 📱 Screenshots

### 1. Login / Register

```
┌─────────────────────────────┐
│   🅿️ Hệ Thống Đỗ Xe        │
│   Đăng nhập tài khoản       │
├─────────────────────────────┤
│ Số điện thoại: [0912...   ]│
│ Mật khẩu:      [••••••    ]│
│                             │
│     [  Đăng nhập  ]         │
│                             │
│  Chưa có tài khoản?         │
│     Đăng ký ngay →          │
└─────────────────────────────┘
```

### 2. Dashboard

```
┌─────────────────────────────────────┐
│ 🅿️ Đỗ Xe Thông Minh [Đăng xuất]   │
├─────────────────────────────────────┤
│ [  2 xe  ] [  3 lịch  ] [  0đ nợ ]│
│                                     │
│  [🚗 Đăng ký xe] [📅 Đặt chỗ]     │
│        [💳 Thanh toán nợ]          │
└─────────────────────────────────────┘
```

### 3. Vehicle Registration

```
┌─────────────────────────────┐
│  Quản Lý Xe                 │
│  [+ Đăng ký xe mới]         │
├─────────────────────────────┤
│ 🏍️ 30A12345  [Mặc định]   │
│    Xe máy                   │
│    [Đặt MĐ] [Xóa]          │
├─────────────────────────────┤
│ 🚗 51F98765                 │
│    Ô tô                     │
│    [Đặt MĐ] [Xóa]          │
└─────────────────────────────┘
```

---

## 🎉 Hoàn Thành!

Bây giờ người dùng có thể:
✅ Đăng ký và đăng nhập
✅ Quản lý xe của mình
✅ Đặt lịch trước và chọn phương thức thanh toán
✅ Xem và thanh toán nợ cước

**Happy Parking! 🚗💨**
