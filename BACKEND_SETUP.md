# Hướng dẫn Khởi động Backend Parking System

## 1. Chuẩn bị MySQL

### Kiểm tra MySQL Server đang chạy

```bash
# Trên Windows PowerShell
Get-Service MySQL80  # Nếu phiên bản MySQL 8.0
# Hoặc mở MySQL Workbench để kiểm tra kết nối

# Nếu MySQL không chạy, bật MySQL Service:
Start-Service MySQL80  # Hoặc tên service của bạn
```

### Xác định mật khẩu MySQL Root

1. Mở MySQL Workbench
2. Kết nối đến MySQL Server
3. Ghi lại thông tin:
   - **Host**: localhost
   - **Port**: 3306 (mặc định)
   - **User**: root
   - **Password**: (ghi lại password của bạn)

## 2. Cập nhật .env

Edit file `backend/.env` và điền thông tin MySQL:

```env
# Server
PORT=5000
NODE_ENV=development

# MySQL Database
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_password_here    # <-- THAY ĐỔI NÀY
DB_NAME=parking_system

# JWT
JWT_SECRET=your_jwt_secret_key_here
```

**Ví dụ** nếu root user không có password:

```env
DB_PASSWORD=
```

**Ví dụ** nếu root user có password:

```env
DB_PASSWORD=your_mysql_password_123
```

## 3. Khởi động Backend

### Bước 1: Cài đặt dependencies

```bash
cd backend
npm install
```

### Bước 2: Khởi tạo database (lần đầu)

```bash
npm run setup-db
```

Output kỳ vọng:

```
 Đang khởi tạo database...
 Database sync thành công
  Dữ liệu cũ đã xóa
Đã thêm 5 session test

Thống kê:
   - Tổng cộng: 5 sessions
   - Đang gửi: 2
   - Đã thanh toán: 2
   - Chờ thanh toán: 1

 Khởi tạo database thành công!
```

### Bước 3: Chạy Backend

```bash
npm run dev
```

Output kỳ vọng:

```
[nodemon] 3.1.11
[nodemon] watching path(s): src\**\* start.js
[nodemon] starting `node start.js`

📦 Kết nối MySQL...
✅ Kết nối MySQL thành công
✅ Database tables synchronized
🚀 Backend Server: http://localhost:5000
📚 API Documentation: http://localhost:5000/
💡 WebSocket connected

[nodemon] waiting for file changes...
```

## 4. Kiểm tra API Endpoints

Mở browser hoặc Postman, test các endpoint:

### Lấy danh sách xe

```bash
GET http://localhost:5000/api/parking/sessions
```

Kỳ vọng response:

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "license_plate": "51A-12345",
      "vehicle_type": "car",
      "status": "IN_PARKING",
      "payment_status": "pending",
      "amount": 0,
      "time_in": "2025-01-29T12:00:00.000Z",
      "time_out": null,
      "created_at": "2025-01-29T14:00:00.000Z",
      "updated_at": "2025-01-29T14:00:00.000Z"
    },
    ...
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 5,
    "total_pages": 1
  }
}
```

### Lấy xe đang gửi

```bash
GET http://localhost:5000/api/parking/sessions/active
```

### Lấy thống kê

```bash
GET http://localhost:5000/api/parking/sessions/stats
```

### Health check

```bash
GET http://localhost:5000/api/health
```

## 5. Khởi động Frontend

### Bước 1: Cài dependencies

```bash
cd frontend
npm install
```

### Bước 2: Chạy Frontend

```bash
npm run dev
```

Frontend sẽ chạy trên: http://localhost:5000 (Vite proxy)

Frontend UI sẽ tự động gọi API từ backend để lấy danh sách xe.

## 6. Troubleshooting

### Lỗi: "Access denied for user 'root'@'localhost'"

- Kiểm tra MySQL Server có chạy không
- Kiểm tra password trong `.env` có đúng không
- Thử reset MySQL:
  ```bash
  mysql -h localhost -u root -p
  # Nhập password khi được hỏi
  ```

### Lỗi: "Cannot find module 'mysql2'"

```bash
cd backend
npm install
```

### Frontend không kết nối tới Backend

1. Kiểm tra backend đang chạy (port 5000)
2. Kiểm tra Vite config (frontend/vite.config.js) có proxy tới backend không
3. Kiểm tra browser console có lỗi CORS không

### Database bị lỗi, muốn reset

```bash
npm run setup-db
```

Script này sẽ:

- Sync lại database schema
- Xóa dữ liệu cũ
- Thêm lại dữ liệu test

## 7. Cấu trúc API

| Method | Endpoint                             | Mô tả                    |
| ------ | ------------------------------------ | ------------------------ |
| GET    | `/api/parking/sessions`              | Lấy tất cả sessions      |
| GET    | `/api/parking/sessions/active`       | Lấy xe đang gửi          |
| GET    | `/api/parking/sessions/stats`        | Lấy thống kê             |
| GET    | `/api/parking/sessions/:id`          | Lấy chi tiết xe          |
| POST   | `/api/parking/sessions`              | Xe vào (tạo session mới) |
| PUT    | `/api/parking/sessions/:id`          | Cập nhật session         |
| DELETE | `/api/parking/sessions/:id`          | Xóa session              |
| POST   | `/api/parking/sessions/:id/checkout` | Xe ra (tính phí)         |
| POST   | `/api/parking/sessions/:id/pay`      | Thanh toán               |

## 8. Thông tin liên hệ

Nếu gặp vấn đề, kiểm tra:

1. MySQL Server có chạy không
2. `.env` file có đúng không
3. Port 5000 có bị chiếm không: `netstat -ano | findstr :5000`
4. Frontend proxy configuration

---

**Tác giả**: Parking Admin Team  
**Ngày cập nhật**: 2025-01-29  
**Phiên bản**: 1.0.0
