# 🚀 JETSON NANO - BACKEND INTEGRATION

## TÓM TẮT NHANH

**Jetson Nano KHÔNG trực tiếp vào Web Admin**, mà giao tiếp qua Backend API:

```
┌────────────────────────────────────────────────────────────────┐
│                    LUỒNG DỮ LIỆU HỆ THỐNG                      │
└────────────────────────────────────────────────────────────────┘

1️⃣ JETSON NANO (Camera + AI)
   ↓
   📸 Nhận diện biển số: "30A12345"
   ↓
   🔄 HTTP POST Request
   ↓
2️⃣ BACKEND API (Node.js)
   ↓
   ✅ Nhận request từ Jetson
   ↓
   💾 Lưu vào MySQL database
   ↓
   🔢 Tính phí đỗ xe
   ↓
   📡 Emit WebSocket event
   ↓
3️⃣ WEB ADMIN (React)
   ↓
   📊 Hiển thị realtime
   ↓
   👀 Admin xem và quản lý
```

---

## ⚡ FILES MỚI ĐÃ TẠO

### Backend:

- ✅ `backend/src/controllers/aiWebhook.controller.js` - Xử lý request từ Jetson
- ✅ `backend/src/routes/ai.routes.js` - API routes cho AI

### Jetson Nano:

- ✅ `AI/jetson_nano_client.py` - Python client để gọi API
- ✅ `AI/JETSON_INTEGRATION.md` - Hướng dẫn chi tiết

---

## 🔌 API ENDPOINTS ĐÃ TẠO

| Method | Endpoint                | Mô tả                     |
| ------ | ----------------------- | ------------------------- |
| GET    | `/api/ai/health`        | Kiểm tra kết nối          |
| GET    | `/api/ai/stats`         | Lấy thống kê xe trong bãi |
| POST   | `/api/ai/vehicle-entry` | Xe VÀO bãi                |
| POST   | `/api/ai/vehicle-exit`  | Xe RA khỏi bãi            |

---

## 🎯 CÁCH SỬ DỤNG

### 1. Trên Jetson Nano:

```python
from jetson_nano_client import ParkingSystemClient

# Khởi tạo client
client = ParkingSystemClient(
    backend_url="http://192.168.1.100:5000",  # IP của backend
    camera_id="CAM_ENTRY_01"
)

# Khi phát hiện xe VÀO
client.send_vehicle_entry(
    license_plate="30A12345",
    vehicle_type="car"
)

# Khi phát hiện xe RA
client.send_vehicle_exit(
    license_plate="30A12345"
)
```

### 2. Backend sẽ tự động:

- ✅ Lưu vào database
- ✅ Tính phí đỗ xe
- ✅ Gửi WebSocket đến Web Admin
- ✅ Tạo QR thanh toán (khi xe ra)

### 3. Web Admin tự động:

- ✅ Hiển thị xe mới vào danh sách
- ✅ Cập nhật realtime không cần refresh
- ✅ Hiển thị phí và QR code thanh toán

---

## 🏗️ KIẾN TRÚC CHI TIẾT

```python
# Jetson Nano - Camera cổng VÀO
import requests

def on_detect_vehicle_entry(license_plate):
    requests.post("http://backend:5000/api/ai/vehicle-entry", json={
        "license_plate": license_plate,
        "vehicle_type": "car",
        "camera_id": "CAM_ENTRY_01"
    })
```

```javascript
// Backend - aiWebhook.controller.js
async vehicleEntry(req, res) {
  // Tạo parking session
  const session = await ParkingSession.create({
    license_plate: req.body.license_plate,
    vehicle_type: req.body.vehicle_type,
    status: "IN_PARKING"
  });

  // Emit WebSocket
  io.emit("session:created", session);

  return res.json({ success: true, data: session });
}
```

```javascript
// Frontend - useWebSocket.js
socket.on("session:created", (data) => {
  // Web Admin tự động cập nhật danh sách xe
  refreshData();
});
```

---

## 📋 CHECKLIST TRIỂN KHAI

### Backend:

- [x] Tạo AI webhook controller
- [x] Tạo API routes
- [x] Thêm logic tính phí
- [x] Tích hợp WebSocket
- [ ] Thêm authentication (optional)
- [ ] Thêm rate limiting (optional)

### Jetson Nano:

- [x] Python client
- [x] Hướng dẫn sử dụng
- [ ] Cài đặt trên thiết bị thật
- [ ] Tích hợp với AI model
- [ ] Test với camera thật

### Network:

- [ ] Đảm bảo Jetson và Backend cùng network
- [ ] Cấu hình firewall
- [ ] Setup static IP cho backend

---

## 🧪 TEST NHANH

### 1. Start Backend:

```bash
cd backend
npm run dev
```

### 2. Test API từ Jetson (hoặc máy khác):

```bash
# Health check
curl http://localhost:5000/api/ai/health

# Test xe vào
curl -X POST http://localhost:5000/api/ai/vehicle-entry \
  -H "Content-Type: application/json" \
  -d '{
    "license_plate": "30A12345",
    "vehicle_type": "car",
    "camera_id": "CAM_TEST"
  }'

# Test xe ra
curl -X POST http://localhost:5000/api/ai/vehicle-exit \
  -H "Content-Type: application/json" \
  -d '{
    "license_plate": "30A12345",
    "camera_id": "CAM_TEST"
  }'
```

### 3. Kiểm tra Web Admin:

- Mở http://localhost:3000
- Vào trang "Xe đang gửi"
- Sẽ thấy xe mới vừa thêm (realtime)

---

## 🔥 FLOW HOÀN CHỈNH

```
📸 Camera phát hiện xe VÀO
    ↓
🤖 AI nhận diện: "30A-12345" + "car"
    ↓
📤 Jetson gửi POST /api/ai/vehicle-entry
    ↓
🖥️ Backend nhận request
    ↓
💾 Tạo record MySQL: status = "IN_PARKING"
    ↓
📡 Emit WebSocket: "session:created"
    ↓
🌐 Web Admin nhận WebSocket
    ↓
📊 Hiển thị xe mới trong danh sách

--- Sau vài giờ ---

📸 Camera phát hiện xe RA
    ↓
🤖 AI nhận diện: "30A-12345"
    ↓
📤 Jetson gửi POST /api/ai/vehicle-exit
    ↓
🖥️ Backend nhận request
    ↓
🔢 Tính phí: 2.5 giờ = 15,000đ
    ↓
💾 Update record: status = "WAIT_PAYMENT", amount = 15000
    ↓
💳 Tạo QR code SePay
    ↓
📡 Emit WebSocket: "session:updated"
    ↓
🌐 Web Admin nhận WebSocket
    ↓
📊 Hiển thị phí + QR thanh toán
```

---

## 💡 LƯU Ý QUAN TRỌNG

1. **Jetson Nano CẦN biết IP của Backend**
   - Dùng Static IP hoặc DDNS
   - Ví dụ: `192.168.1.100:5000`

2. **Backend CẦN accessible từ Jetson**
   - Cùng mạng LAN, hoặc
   - Public IP + Port forwarding

3. **Web Admin KHÔNG cần trực tiếp giao tiếp với Jetson**
   - Web Admin chỉ kết nối Backend
   - Backend là trung gian

4. **Realtime update qua WebSocket**
   - Jetson → Backend → WebSocket → Web Admin
   - Không cần polling

5. **Bảo mật**
   - Thêm API Key authentication
   - HTTPS cho production
   - Rate limiting để tránh spam

---

## 📞 SUPPORT

Nếu có vấn đề:

1. Check backend logs
2. Check Jetson logs
3. Test API bằng curl/Postman
4. Check network connectivity

---

✅ **Đã sẵn sàng tích hợp Jetson Nano!**
