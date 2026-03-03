# 🚀 HƯỚNG DẪN CHẠY JETSON NANO VỚI BACKEND

## 📋 TỔNG QUAN

Sau khi chỉnh sửa, file `deepstream_crop.py` đã có khả năng:

- Detect biển số bằng YOLO + DeepStream
- Đọc chữ bằng PaddleOCR
- **TỰ ĐỘNG GỬI LÊN BACKEND API** qua HTTP POST

---

## 🔧 CÀI ĐẶT TRÊN JETSON NANO

### 1. Cài dependencies

```bash
cd /path/to/deepstream_yolo

# Cài Python packages
pip3 install requests paddleocr paddlepaddle opencv-python numpy

# Hoặc nếu có GPU (CUDA)
pip3 install requests paddleocr paddlepaddle-gpu opencv-python numpy
```

### 2. Kiểm tra backend đang chạy

Trên máy server (backend), đảm bảo backend đang chạy:

```bash
cd backend
npm run dev

# Backend sẽ chạy ở: http://192.168.1.100:5000
```

Test API từ Jetson:

```bash
# Từ Jetson, test kết nối
curl http://192.168.1.100:5000/api/ai/health

# Kết quả mong đợi:
# {"success":true,"message":"AI Webhook API is ready",...}
```

---

## 🎯 CÁCH CHẠY

### Cú pháp đầy đủ:

```bash
python3 deepstream_crop.py \
  --source rtsp://admin:password@192.168.1.13:554/stream \
  --ocr \
  --backend http://192.168.1.100:5000/api/ai/vehicle-entry \
  --camera-id CAM_ENTRY_01 \
  --gate-mode
```

### Giải thích tham số:

| Tham số        | Mô tả                            | Ví dụ                                            |
| -------------- | -------------------------------- | ------------------------------------------------ |
| `--source`     | RTSP camera URL                  | `rtsp://admin:pass@192.168.1.13:554/stream`      |
| `--ocr`        | Bật PaddleOCR để đọc biển        | (flag, không cần giá trị)                        |
| `--backend`    | URL API backend                  | `http://192.168.1.100:5000/api/ai/vehicle-entry` |
| `--camera-id`  | ID camera (để backend phân biệt) | `CAM_ENTRY_01` hoặc `CAM_EXIT_01`                |
| `--gate-mode`  | Mode cổng (phản hồi nhanh)       | (flag, không cần giá trị)                        |
| `--no-display` | Không hiển thị video (headless)  | (flag, không cần giá trị)                        |

---

## 📷 SETUP 2 CAMERA (CỔNG VÀO + CỔNG RA)

### Camera cổng VÀO:

```bash
python3 deepstream_crop.py \
  --source rtsp://admin:password@192.168.1.13:554/stream1 \
  --ocr \
  --backend http://192.168.1.100:5000/api/ai/vehicle-entry \
  --camera-id CAM_ENTRY_01 \
  --gate-mode \
  --no-display
```

### Camera cổng RA (terminal khác):

```bash
python3 deepstream_crop.py \
  --source rtsp://admin:password@192.168.1.14:554/stream1 \
  --ocr \
  --backend http://192.168.1.100:5000/api/ai/vehicle-exit \
  --camera-id CAM_EXIT_01 \
  --gate-mode \
  --no-display
```

---

## 🔄 FLOW HOẠT ĐỘNG

```
1️⃣ Jetson DeepStream detect biển số
   ↓
2️⃣ YOLOv8 + Tracker phát hiện xe
   ↓
3️⃣ Crop ảnh biển số
   ↓
4️⃣ PaddleOCR đọc chữ: "30A-12345"
   ↓
5️⃣ Confidence >= 50% → GỬI HTTP POST
   ↓
   POST http://backend:5000/api/ai/vehicle-entry
   Body: {
     "license_plate": "30A-12345",
     "vehicle_type": "car",
     "camera_id": "CAM_ENTRY_01",
     "timestamp": "2026-02-14T10:30:00Z",
     "confidence": 0.85
   }
   ↓
6️⃣ Backend nhận request
   ↓
7️⃣ Lưu vào MySQL: status = "IN_PARKING"
   ↓
8️⃣ Emit WebSocket → Web Admin
   ↓
9️⃣ Web Admin hiển thị xe mới (realtime)
```

---

## 📊 OUTPUT LOGS MẪU

Khi chạy thành công:

```
==============================================================
  DeepStream Crop Biển Số (HW Decode + NvDCF Tracker)
==============================================================
  Source     : rtsp://admin:***@192.168.1.13:554/stream
  Engine     : /path/to/best.engine
  Infer cfg  : config_infer_primary_yoloV8.txt
  Output     : plates
  Min conf   : 0.3
  Gate mode  : ON
  Buffer     : 0.0s
  OCR        : ON
  Display    : OFF
  Backend    : http://192.168.1.100:5000/api/ai/vehicle-entry
  Camera ID  : CAM_ENTRY_01
==============================================================
[OCR] Initializing PaddleOCR...
[OCR] Ready.
[INFO] Starting pipeline...
[PIPELINE] Video pad linked: video/x-h264
[INFO] Running... Ctrl+C to stop

  [OK] 30A12345 (85%) BSD conf=0.92
  ✅ [BACKEND] Sent: 30A12345 -> http://192.168.1.100:5000/api/ai/vehicle-entry
  [CROP] plates/stream_0_frame_234_obj_1.jpg

  [OK] 51G98765 (78%) BSV conf=0.88
  ✅ [BACKEND] Sent: 51G98765 -> http://192.168.1.100:5000/api/ai/vehicle-entry

[INFO] Frame 300 | FPS: 28.5 | Crops: 12
```

---

## 🐛 TROUBLESHOOTING

### 1. Không kết nối được backend

**Lỗi:** `❌ [BACKEND] Exception: Connection refused`

**Fix:**

```bash
# Kiểm tra backend có chạy không
curl http://192.168.1.100:5000/api/ai/health

# Kiểm tra firewall
sudo ufw allow 5000

# Ping IP
ping 192.168.1.100
```

### 2. Backend báo lỗi "Xe này đang gửi trong bãi"

**Nguyên nhân:** Biển số đã có trong database với status `IN_PARKING`

**Fix:**

- Đợi xe ra (gửi từ camera EXIT)
- Hoặc xóa session trong Web Admin
- Hoặc xóa trong MySQL:

```sql
DELETE FROM parking_sessions WHERE license_plate = '30A12345' AND status = 'IN_PARKING';
```

### 3. OCR không đọc được biển

**Lỗi:** `[CROP] (no OCR text)`

**Fix:**

- Kiểm tra ảnh crop trong thư mục `plates/`
- Độ phân giải camera có đủ không (>= 720p)
- Góc camera có bị nghiêng quá không
- Thử tăng min_conf trong config

### 4. Request bị spam (gửi cùng 1 biển nhiều lần)

**Code đã xử lý:** Cooldown 60 giây cho cùng 1 biển số

Nếu muốn thay đổi, sửa trong code:

```python
# Line ~278
if text not in plate_seen or (now - plate_seen.get(text, 0)) > cooldown_sec:
```

### 5. DeepStream không chạy

**Lỗi:** `GStreamer-CRITICAL **: ...`

**Fix:**

```bash
# Kiểm tra DeepStream đã cài chưa
dpkg -l | grep deepstream

# Test pipeline GStreamer
gst-launch-1.0 videotestsrc ! nvvideoconvert ! nvdsosd ! nveglglessink

# Rebuild engine nếu cần
# (xem README_OCR.md)
```

---

## 💡 TIPS & TRICKS

### 1. Chạy nền với systemd

Tạo file `/etc/systemd/system/parking-entry.service`:

```ini
[Unit]
Description=Parking Entry Camera
After=network.target

[Service]
Type=simple
User=jetson
WorkingDirectory=/home/jetson/deepstream_yolo
ExecStart=/usr/bin/python3 deepstream_crop.py --source rtsp://... --ocr --backend http://192.168.1.100:5000/api/ai/vehicle-entry --camera-id CAM_ENTRY_01 --gate-mode --no-display
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

Enable & start:

```bash
sudo systemctl enable parking-entry
sudo systemctl start parking-entry
sudo systemctl status parking-entry

# Xem log:
sudo journalctl -u parking-entry -f
```

### 2. Retry khi backend down

Code đã có xử lý exception, chỉ print lỗi và tiếp tục.

Nếu muốn retry, có thể thêm:

```python
# Line ~80 trong send_to_backend()
for retry in range(3):
    try:
        response = requests.post(...)
        break
    except Exception as e:
        if retry < 2:
            time.sleep(1)
        else:
            print(f"  ❌ [BACKEND] Failed after 3 retries: {e}")
```

### 3. Log sang file

```bash
python3 deepstream_crop.py ... 2>&1 | tee /var/log/parking-entry.log
```

### 4. Monitor performance

```bash
# Trong terminal khác
watch -n 1 'tail -20 /var/log/parking-entry.log'

# Hoặc dùng jtop
sudo jtop
```

---

## 📈 PERFORMANCE

Trên **Jetson Orin Nano** (8GB):

- **FPS:** ~25-30 FPS (với 1 camera 1080p)
- **Latency:** < 100ms (detect → OCR → send backend)
- **CPU:** ~30-40%
- **GPU:** ~50-60%

Trên **Jetson Nano** (4GB):

- **FPS:** ~12-15 FPS
- **Latency:** ~200-300ms
- Cần giảm resolution camera xuống 720p

---

## ✅ CHECKLIST TRIỂN KHAI

- [ ] Backend đang chạy và accessible từ Jetson
- [ ] Test API: `curl http://backend:5000/api/ai/health`
- [ ] Camera RTSP hoạt động: `gst-launch-1.0 rtspsrc location=rtsp://... ! fakesink`
- [ ] DeepStream engine file có sẵn: `best.engine`
- [ ] PaddleOCR installed: `python3 -c "from paddleocr import PaddleOCR"`
- [ ] Requests library: `python3 -c "import requests"`
- [ ] Chạy test: `python3 deepstream_crop.py --backend http://... --ocr`
- [ ] Kiểm tra Web Admin: xe mới xuất hiện trong danh sách
- [ ] Setup systemd service (nếu cần chạy tự động)

---

**🎉 Hoàn tất! Giờ Jetson Nano đã tích hợp hoàn toàn với hệ thống backend!**
