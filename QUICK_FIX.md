# 🛠️ Fix Lỗi "Lỗi máy chủ. Vui lòng thử lại sau."

## ✅ Đã Fix:

### 1. **Thêm Payment & Webhook Routes vào Backend**

- ✅ File `backend/src/app.js` đã được cập nhật
- ✅ Thêm `paymentRoutes` và `webhookRoutes`

### 2. **Cấu hình SePay trong .env**

- ✅ File `backend/.env` đã có đầy đủ SEPAY config

### 3. **Đăng ký Payment Model**

- ✅ File `backend/start.js` đã import Payment model

---

## 🚀 Cách chạy lại:

### Bước 1: Chạy Migrations

**Cách dễ nhất (Khuyến nghị):**

```bash
cd backend
node run-migrations.js
```

**Hoặc dùng .bat file:**

```bash
cd backend
run-migrations.bat
```

Script sẽ tự động:

- ✅ Thêm columns `source` và `camera_id` vào `parking_sessions`
- ✅ Tạo table `payments`
- ✅ Tạo indexes

---

### Bước 2: Start Backend

```bash
cd backend
npm run dev
```

Nếu thành công, sẽ thấy:

```
✅ Kết nối MySQL thành công
🚀 Backend running on http://localhost:5000
🔌 Socket.IO ready
```

---

### Bước 3: Start Frontend

```bash
cd frontend
npm run dev
```

Nếu thành công, sẽ thấy:

```
  VITE v5.x.x  ready in xxx ms

  ➜  Local:   http://localhost:5173/
  ➜  Network: use --host to expose
```

---

## 🐛 Nếu vẫn lỗi:

### Lỗi: "Cannot find module 'axios'"

```bash
cd backend
npm install axios
```

### Lỗi: "payments table doesn't exist"

```bash
# Chạy migration
cd backend
node run-migrations.js
```

### Lỗi: Backend không start

```bash
# Check MySQL có chạy không
# Windows: mở XAMPP/MySQL Workbench
# Mac: brew services start mysql

# Check password trong .env có đúng không
cat backend/.env | grep DB_PASSWORD
```

### Lỗi: Frontend không connect được backend

- Check backend đang chạy port 5000
- Check `frontend/src/services/api.js` có baseURL đúng: `http://localhost:5000`

---

## 📋 Checklist sau khi sửa:

- [ ] Backend chạy thành công trên port 5000
- [ ] Frontend chạy thành công trên port 5173
- [ ] Database có table `payments` và `parking_sessions`
- [ ] Table `parking_sessions` có columns `source` và `camera_id`
- [ ] API `/api/health` trả về 200 OK
- [ ] API `/api/payment/create` không còn lỗi 404

---

## 🎯 Test thanh toán:

1. Mở http://localhost:5173
2. Login vào admin panel
3. Tạo xe vào (hoặc click "Xe ra" nếu đã có xe)
4. Click nút **"💳 Thanh toán QR"**
5. Sẽ thấy QR code và thông tin chuyển khoản

**Nếu thấy lỗi:** Check console (F12) để xem lỗi cụ thể.

---

## 💡 Các API endpoints đã thêm:

```
POST   /api/payment/create          - Tạo thanh toán mới
GET    /api/payment/status/:code    - Check trạng thái
POST   /api/payment/verify          - Xác minh thanh toán
GET    /api/payment/list            - Danh sách payments
POST   /api/webhook/sepay           - Webhook từ SePay
```

---

✅ **Lỗi đã được fix! Giờ có thể sử dụng thanh toán QR SePay.** 🎉
