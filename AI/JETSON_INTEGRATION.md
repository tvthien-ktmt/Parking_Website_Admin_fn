# HƯỚNG DẪN TÍCH HỢP JETSON NANO VỚI HỆ THỐNG PARKING

## 📋 TỔNG QUAN

Jetson Nano sẽ chạy AI nhận diện biển số xe, sau đó gửi dữ liệu đến Backend qua HTTP API.

```
┌──────────────────┐       HTTP POST        ┌──────────────┐       WebSocket      ┌──────────────┐
│  JETSON NANO     │  ─────────────────>    │   BACKEND    │  ─────────────────>  │  WEB ADMIN   │
│  - Camera        │   /api/ai/vehicle-*    │   Node.js    │   Real-time update   │   (React)    │
│  - AI Model      │                        │  - Tính phí  │                      │  - Hiển thị  │
│  - Python Client │                        │  - Lưu DB    │                      │  - Quản lý   │
└──────────────────┘                        └──────────────┘                      └──────────────┘
```

---

## 🔧 CÀI ĐẶT TRÊN JETSON NANO

### 1. Cài đặt Python dependencies

```bash
# Cài đặt requests library
pip3 install requests

# Nếu cần xử lý ảnh
pip3 install opencv-python pillow
```

### 2. Copy file client

```bash
# Copy file jetson_nano_client.py vào Jetson Nano
scp jetson_nano_client.py jetson@<JETSON_IP>:/home/jetson/parking/

# SSH vào Jetson
ssh jetson@<JETSON_IP>
```

### 3. Cấu hình

Mở file `jetson_nano_client.py` và sửa:

```python
# Thay đổi IP backend
BACKEND_URL = "http://192.168.1.100:5000"  # IP của server backend

# Thay đổi ID camera
CAMERA_ID = "CAM_ENTRY_01"  # Hoặc "CAM_EXIT_01"
```

---

## 🚀 SỬ DỤNG

### Test kết nối

```python
from jetson_nano_client import ParkingSystemClient

client = ParkingSystemClient(
    backend_url="http://192.168.1.100:5000",
    camera_id="CAM_ENTRY_01"
)

# Test connection
if client.test_connection():
    print("✅ Kết nối thành công!")
```

### Gửi sự kiện xe VÀO

```python
result = client.send_vehicle_entry(
    license_plate="30A12345",
    vehicle_type="car",  # car, motorcycle, truck, bus
    image_path="/path/to/image.jpg"  # Optional
)

if result['success']:
    print(f"Xe vào thành công! Session ID: {result['session_id']}")
```

### Gửi sự kiện xe RA

```python
result = client.send_vehicle_exit(
    license_plate="30A12345",
    image_path="/path/to/image.jpg"  # Optional
)

if result['success']:
    print(f"Xe ra! Phí: {result['parking_fee']}đ")
    print(f"Thời gian: {result['duration']} giờ")
```

---

## 📡 API ENDPOINTS

### 1. Health Check

```
GET /api/ai/health
```

Response:

```json
{
  "success": true,
  "message": "AI Webhook API is ready",
  "timestamp": "2026-02-14T10:30:00Z"
}
```

### 2. Vehicle Entry (Xe vào)

```
POST /api/ai/vehicle-entry
Content-Type: application/json

{
  "license_plate": "30A12345",
  "vehicle_type": "car",
  "camera_id": "CAM_ENTRY_01",
  "timestamp": "2026-02-14T10:30:00Z",
  "image_base64": "..." // Optional
}
```

Response:

```json
{
  "success": true,
  "message": "Xe vào thành công",
  "data": {
    "id": 123,
    "license_plate": "30A12345",
    "vehicle_type": "car",
    "time_in": "2026-02-14T10:30:00Z",
    "status": "IN_PARKING"
  }
}
```

### 3. Vehicle Exit (Xe ra)

```
POST /api/ai/vehicle-exit
Content-Type: application/json

{
  "license_plate": "30A12345",
  "camera_id": "CAM_EXIT_01",
  "timestamp": "2026-02-14T12:30:00Z"
}
```

Response:

```json
{
  "success": true,
  "message": "Xe ra thành công",
  "data": {
    "session": {...},
    "parking_duration": "2.00",
    "parking_fee": 10000,
    "qr_payment_url": "/api/payment/qr/123"
  }
}
```

### 4. Get Stats

```
GET /api/ai/stats
```

Response:

```json
{
  "success": true,
  "data": {
    "total_in_parking": 15,
    "total_sessions": 234,
    "recent_entries": [...]
  }
}
```

---

## 🔐 BẢO MẬT (Optional)

Để bảo mật API, thêm API Key authentication:

### Backend (thêm middleware):

```javascript
// src/middlewares/apiKeyAuth.js
const validateApiKey = (req, res, next) => {
  const apiKey = req.headers["x-api-key"];

  if (!apiKey || apiKey !== process.env.AI_API_KEY) {
    return res.status(401).json({
      success: false,
      message: "Invalid API Key",
    });
  }

  next();
};
```

### Jetson Nano:

```python
client = ParkingSystemClient(
    backend_url="http://192.168.1.100:5000",
    camera_id="CAM_ENTRY_01",
    api_key="YOUR_SECRET_API_KEY"
)
```

---

## 📝 TÍCH HỢP VỚI AI MODEL

### Ví dụ với YOLO/OpenCV:

```python
import cv2
from jetson_nano_client import ParkingSystemClient

# Khởi tạo client
client = ParkingSystemClient("http://192.168.1.100:5000", "CAM_ENTRY_01")

# Khởi tạo camera
cap = cv2.VideoCapture(0)

# AI model (giả sử đã có)
def detect_license_plate(frame):
    # TODO: Implement AI detection
    # Return: license_plate, vehicle_type, confidence
    return "30A12345", "car", 0.95

while True:
    ret, frame = cap.read()
    if not ret:
        break

    # Phát hiện biển số
    plate, vehicle_type, confidence = detect_license_plate(frame)

    if confidence > 0.8:  # Chỉ gửi khi confidence cao
        # Lưu ảnh
        image_path = f"/tmp/{plate}_{timestamp}.jpg"
        cv2.imwrite(image_path, frame)

        # Gửi đến backend
        result = client.send_vehicle_entry(
            license_plate=plate,
            vehicle_type=vehicle_type,
            image_path=image_path
        )

        if result['success']:
            print(f"✅ Đã gửi: {plate}")
```

---

## 🧪 TEST

### Chạy test script:

```bash
cd /home/jetson/parking
python3 jetson_nano_client.py
```

Output mẫu:

```
==================================================
JETSON NANO - PARKING SYSTEM CLIENT
==================================================
✅ Kết nối backend thành công: http://192.168.1.100:5000

--- TEST: Xe vào ---
🚗 ➡️  Xe VÀO: 30A12345 | ID: 123

⏳ Đợi 5 giây...

--- TEST: Xe ra ---
🚗 ⬅️  Xe RA: 30A12345 | Phí: 10000đ | Thời gian: 0.00h

--- Thống kê ---
📊 Xe trong bãi: 0

✅ Hoàn thành test!
```

---

## 📞 TROUBLESHOOTING

### 1. Không kết nối được backend

```bash
# Kiểm tra backend có chạy không
curl http://192.168.1.100:5000/api/ai/health

# Ping IP
ping 192.168.1.100

# Kiểm tra firewall
sudo ufw status
```

### 2. Lỗi timeout

- Tăng timeout trong code:

```python
response = requests.post(url, json=data, timeout=30)
```

### 3. Backend không nhận được request

- Kiểm tra CORS trong backend
- Kiểm tra log backend: `tail -f logs/backend.log`

---

## 🎯 BEST PRACTICES

1. **Retry mechanism**: Thêm retry khi mất kết nối
2. **Queue system**: Dùng queue khi network không ổn định
3. **Logging**: Log tất cả sự kiện ra file
4. **Error handling**: Handle tất cả exceptions
5. **Image compression**: Nén ảnh trước khi gửi để tiết kiệm bandwidth

---

## 📊 MONITORING

Monitor performance của Jetson Nano:

```bash
# CPU/GPU usage
jtop

# Network traffic
iftop

# Process monitoring
htop
```

---

Chúc bạn tích hợp thành công! 🚀
