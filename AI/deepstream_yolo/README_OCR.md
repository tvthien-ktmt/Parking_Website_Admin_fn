# OCR biển số với PaddleOCR

Service đọc chữ trên ảnh crop biển số do DeepStream lưu (thư mục `plates/` trong project).

## Quan trọng: Khi nào thì đọc được biển số?

**Có đọc được** khi bạn chạy **cả hai** cùng lúc:

1. **DeepStream** – detect biển số và lưu ảnh crop vào thư mục `plates/`.
2. **OCR service** (`python3 ocr_service.py`) – watch thư mục `plates/`, mỗi ảnh mới → PaddleOCR → ghi file `.txt`.

Chỉ chạy DeepStream thôi thì **chỉ có ảnh**, không có bước đọc chữ. Phải mở thêm terminal chạy `ocr_service.py` thì mới có kết quả biển số trong file `.txt`.

## Cài đặt (trên máy chạy DeepStream, Linux)

```bash
# Trong thư mục deepstream_yolo
pip install -r requirements_ocr.txt
```

**Nếu dùng GPU (NVIDIA):**
- Sửa `requirements_ocr.txt`: comment `paddlepaddle`, bỏ comment `paddlepaddle-gpu`.
- Cài đúng phiên bản PaddlePaddle cho CUDA của bạn (xem https://www.paddlepaddle.org.cn/).

## Cách chạy (phải chạy cả 2)

**Quan trọng:** Ứng dụng `deepstream-app` mặc định của NVIDIA **không** hỗ trợ lưu ảnh crop. Để vừa detect vừa **crop lưu ảnh biển số** vào `plates/`, dùng script Python:

**Terminal 1 – DeepStream (có crop vào `plates/`):**

```bash
cd /path/to/deepstream_yolo
python3 deepstream_crop_plates.py -c deepstream_app_config.txt
```

(Nếu chỉ cần xem hình không cần crop, có thể chạy: `deepstream-app -c deepstream_app_config.txt` — khi đó sẽ không có ảnh trong `plates/`.)

**Terminal 2 – OCR service** (watch thư mục `plates/`, đọc biển số và ghi .txt):

```bash
# Trong thư mục deepstream_yolo
python3 ocr_service.py

# Một số option
python3 ocr_service.py /path/to/plate/images   # watch thư mục khác
python3 ocr_service.py --once                  # quét một lần rồi thoát
python3 ocr_service.py --cpu                   # dùng CPU
python3 ocr_service.py --output-dir /tmp/plate_results  # ghi .txt sang thư mục khác
```

**Kết quả:** Với mỗi ảnh (vd. `stream_0_frame_100_obj_0.jpg`) sẽ tạo file cùng tên + `.txt` (vd. `stream_0_frame_100_obj_0.txt`) chứa chuỗi biển số đã đọc.

## Lưu ý

- DeepStream ghi ảnh vào `plates/`, OCR service mặc định watch đúng thư mục đó (cùng cấp với script). Có thể chỉ định `--output-dir` để ghi file `.txt` sang thư mục khác.
- **Crop ảnh biển số:** Ứng dụng `deepstream-app` mặc định **không** lưu crop. Dùng `python3 deepstream_crop_plates.py -c deepstream_app_config.txt` để chạy pipeline có probe crop và ghi ảnh vào `plates/`. Cần môi trường DeepStream (pyds) và OpenCV: `pip install opencv-python-headless numpy`.
- Nếu chạy trên Windows (chỉ test): cài PaddleOCR trên Windows, đổi `output-folder-path` trong `deepstream_app_config.txt` sang đường dẫn Windows và chạy `python ocr_service.py <đường_dẫn_đó>`.
