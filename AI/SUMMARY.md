# 🚀 TỔNG HỢP TÍCH HỢP JETSON NANO - BACKEND

## ✅ ĐÃ HOÀN THÀNH

File `deepstream_crop.py` đã được **TÍCH HỢP HOÀN TOÀN** với Backend API!

---

## 📂 CẤU TRÚC FILES QUAN TRỌNG

| File                      | Mục đích                                            | Sử dụng khi nào           |
| ------------------------- | --------------------------------------------------- | ------------------------- |
| **deepstream_crop.py**    | 🔥 **FILE CHÍNH** - DeepStream + OCR + POST backend | Chạy trên Jetson thật     |
| **test_backend.py**       | 🧪 Test API backend (giả lập Jetson)                | Test trên máy tính thường |
| **JETSON_USAGE_GUIDE.md** | 📖 Hướng dẫn chi tiết chạy Jetson                   | Đọc để triển khai         |
| jetson_nano_client.py     | Client đơn giản (optional)                          | Nếu muốn viết code riêng  |

---

## 🎯 QUICK START

### 1. Test API trên máy tính (không cần Jetson)

```bash
# Terminal 1: Start backend
cd backend
npm run dev

# Terminal 2: Test API
cd AI
python3 test_backend.py --auto
```

Output:

```
╔══════════════════════════════════════════════════════════╗
║           TEST FULL FLOW - PARKING SYSTEM                ║
╚══════════════════════════════════════════════════════════╝

🏥 TEST HEALTH CHECK
✅ Backend đang chạy!

🚗 TEST XE VÀO: 30A12345
✅ THÀNH CÔNG! Session ID: 123

🚗 TEST XE RA: 30A12345
✅ THÀNH CÔNG! Phí: 10000đ
```

### 2. Chạy trên Jetson thật

```bash
cd deepstream_yolo

# Camera cổng VÀO
python3 deepstream_crop.py \
  --source rtsp://admin:pass@192.168.1.13:554/stream \
  --ocr \
  --backend http://192.168.1.100:5000/api/ai/vehicle-entry \
  --camera-id CAM_ENTRY_01 \
  --gate-mode
```

Output:

```
==============================================================
  DeepStream Crop Biển Số (HW Decode + NvDCF Tracker)
==============================================================
  Backend    : http://192.168.1.100:5000/api/ai/vehicle-entry
  Camera ID  : CAM_ENTRY_01
  OCR        : ON
==============================================================

  [OK] 30A12345 (85%) BSD conf=0.92
  ✅ [BACKEND] Sent: 30A12345 -> http://...
```

📖 **Chi tiết đầy đủ:** Xem [JETSON_USAGE_GUIDE.md](./JETSON_USAGE_GUIDE.md)

---

## 🔄 FLOW HOÀN CHỈNH

```
1️⃣ JETSON (deepstream_crop.py)
   📸 Camera → YOLO detect → 🔤 OCR đọc biển
   ↓
2️⃣ HTTP POST → BACKEND (/api/ai/vehicle-entry)
   💾 Lưu MySQL → 📡 WebSocket broadcast
   ↓
3️⃣ WEB ADMIN
   📊 Hiển thị xe mới (realtime)
```

---

## 🧪 CÁC LỆNH TEST

### Test kết nối backend

```bash
curl http://localhost:5000/api/ai/health
```

### Test xe vào (manual)

```bash
curl -X POST http://localhost:5000/api/ai/vehicle-entry \
  -H "Content-Type: application/json" \
  -d '{
    "license_plate": "30A12345",
    "vehicle_type": "car",
    "camera_id": "CAM_TEST"
  }'
```

### Test xe ra (manual)

```bash
curl -X POST http://localhost:5000/api/ai/vehicle-exit \
  -H "Content-Type: application/json" \
  -d '{
    "license_plate": "30A12345",
    "camera_id": "CAM_TEST"
  }'
```

### Test script Python

```bash
# Auto test (full flow)
python3 test_backend.py --auto

# Interactive mode
python3 test_backend.py

# Test từng bước
python3 test_backend.py --health
python3 test_backend.py --entry 30A12345 car
python3 test_backend.py --exit 30A12345
```

---

## 📡 API ENDPOINTS

| Endpoint                | Method | Mô tả                 | Request Body                               |
| ----------------------- | ------ | --------------------- | ------------------------------------------ |
| `/api/ai/health`        | GET    | Test kết nối          | -                                          |
| `/api/ai/stats`         | GET    | Thống kê xe trong bãi | -                                          |
| `/api/ai/vehicle-entry` | POST   | Xe VÀO                | `{license_plate, vehicle_type, camera_id}` |
| `/api/ai/vehicle-exit`  | POST   | Xe RA                 | `{license_plate, camera_id}`               |

---

## 🔧 CÀI ĐẶT JETSON

```bash
# Dependencies
pip3 install requests paddleocr paddlepaddle opencv-python numpy

# Test thử
cd deepstream_yolo
python3 deepstream_crop.py --help
```

---

## 💡 THAM SỐ QUAN TRỌNG

| Tham số        | Mô tả               | Ví dụ                                            |
| -------------- | ------------------- | ------------------------------------------------ |
| `--source`     | RTSP URL camera     | `rtsp://admin:pass@192.168.1.13:554/stream`      |
| `--backend`    | Backend API URL     | `http://192.168.1.100:5000/api/ai/vehicle-entry` |
| `--camera-id`  | ID camera           | `CAM_ENTRY_01` hoặc `CAM_EXIT_01`                |
| `--ocr`        | Bật OCR đọc biển    | (flag)                                           |
| `--gate-mode`  | Mode cổng (nhanh)   | (flag)                                           |
| `--no-display` | Headless (không UI) | (flag)                                           |

---

## 🐛 TROUBLESHOOTING

### Backend không kết nối được

```bash
# Check backend running
curl http://192.168.1.100:5000/api/ai/health

# Check firewall
sudo ufw allow 5000

# Check network
ping 192.168.1.100
```

### OCR không đọc được biển

- Kiểm tra ảnh trong thư mục `plates/`
- Camera resolution >= 720p
- Góc camera không quá nghiêng

### Request bị spam (cùng 1 biển nhiều lần)

- Code đã xử lý: cooldown 60s
- Chỉ gửi khi confidence >= 50%

---

## 📚 TÀI LIỆU CHI TIẾT

- 📖 [JETSON_USAGE_GUIDE.md](./JETSON_USAGE_GUIDE.md) - Hướng dẫn đầy đủ chạy Jetson
- 📖 [JETSON_INTEGRATION.md](./JETSON_INTEGRATION.md) - Tài liệu kỹ thuật
- 🧪 [test_backend.py](./test_backend.py) - Script test API
- 🔥 [deepstream_crop.py](./deepstream_yolo/deepstream_crop.py) - Source code chính

---

## ✅ CHECKLIST TRIỂN KHAI

**Backend:**

- [x] API endpoints created
- [x] WebSocket integration
- [x] Database models
- [ ] Deploy to production

**Jetson:**

- [x] Code tích hợp backend
- [x] Test script
- [x] Documentation
- [ ] Deploy on real Jetson
- [ ] Setup 2 cameras (entry/exit)

**Testing:**

- [x] Test với curl
- [x] Test với Python script
- [ ] Test với camera thật
- [ ] Test realtime Web Admin

---

**🎉 Hệ thống đã sẵn sàng triển khai!**
