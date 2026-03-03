#!/usr/bin/env python3
"""
OCR Service - Đọc biển số xe bằng PaddleOCR
=============================================
Watch thư mục plates/, mỗi khi có ảnh mới -> PaddleOCR đọc -> ghi kết quả vào .txt
Đồng thời ghi log tổng hợp ra CSV.

Sử dụng:
    python3 ocr_service.py                          # watch thư mục plates/ (mặc định)
    python3 ocr_service.py /path/to/plate/images    # watch thư mục khác
    python3 ocr_service.py --once                   # quét 1 lần rồi thoát
    python3 ocr_service.py --cpu                    # dùng CPU (mặc định dùng GPU)
    python3 ocr_service.py --output-dir /tmp/results
    python3 ocr_service.py --csv plates_log.csv     # ghi CSV log
"""

import sys
import os
import time
import argparse
import re
import csv
from datetime import datetime
from pathlib import Path

try:
    from paddleocr import PaddleOCR
except ImportError:
    print("ERROR: PaddleOCR not found.")
    print("       Install: pip install paddleocr paddlepaddle")
    print("       GPU: pip install paddleocr paddlepaddle-gpu")
    sys.exit(1)

try:
    import cv2
    HAS_CV2 = True
except ImportError:
    HAS_CV2 = False

# ==============================================================================
# Chuẩn hoá biển số Việt Nam
# ==============================================================================
# Biển số VN: 29A-12345, 30E-123.45, 51G-12345, v.v.
VN_PLATE_PATTERN = re.compile(
    r"(\d{2}[A-Z]\d?)"      # Phần đầu: 2 số + 1 chữ + optional 1 số
    r"[-.\s]?"               # Dấu phân cách
    r"(\d{3,5})"             # Phần cuối: 3-5 số
    r"[.\s]?"
    r"(\d{0,2})"             # Có thể có thêm 2 số (biển 2 dòng)
)

# Ký tự thường bị OCR nhầm
CHAR_FIXES = {
    "О": "0", "О": "0", "O": "0", "о": "0",   # Cyrillic / Latin O -> 0
    "І": "1", "I": "1", "l": "1", "|": "1",     # I, l, | -> 1
    "З": "3", "з": "3",                          # Cyrillic З -> 3
    "Б": "6", "б": "6",                          # Б -> 6
    "В": "8",                                     # В -> 8
    "S": "5", "s": "5",                           # S -> 5
    "G": "6", "g": "9",                           # G -> 6, g -> 9
    "D": "0",                                     # D -> 0 (sometimes)
    " ": "", ".": "", "-": "",                    # Remove spaces/dots/dashes for matching
}


def clean_plate_text(raw_text):
    """
    Chuẩn hoá text OCR thành biển số VN.
    Trả về (cleaned_text, raw_original).
    """
    text = raw_text.strip().upper()

    # Gom tất cả dòng OCR thành 1 string
    # Bỏ khoảng trắng thừa
    text = re.sub(r"\s+", " ", text)

    # Fix các ký tự bị nhầm (chỉ áp dụng khi cần)
    fixed = text
    for wrong, right in CHAR_FIXES.items():
        fixed = fixed.replace(wrong, right)

    # Thử match pattern biển VN
    match = VN_PLATE_PATTERN.search(fixed)
    if match:
        parts = [p for p in match.groups() if p]
        plate = "-".join(parts[:2])
        if len(parts) > 2 and parts[2]:
            plate += "." + parts[2]
        return plate, text

    # Nếu không match pattern, trả về text đã clean ký tự đặc biệt
    cleaned = re.sub(r"[^A-Z0-9\-.]", "", fixed)
    return cleaned if cleaned else text, text


# ==============================================================================
# OCR Engine wrapper
# ==============================================================================
class PlateOCR:
    def __init__(self, use_gpu=True, lang="en"):
        """
        Khởi tạo PaddleOCR.
        - lang="en" tốt cho biển số (chữ + số latin).
        - Có thể thử lang="vi" cho tiếng Việt.
        """
        print(f"[OCR] Initializing PaddleOCR (GPU={use_gpu}, lang={lang})...")
        self.ocr = PaddleOCR(
            use_angle_cls=True,     # Phát hiện chữ xoay
            lang=lang,
            use_gpu=use_gpu,
            show_log=False,
            # det_db_thresh=0.3,    # Tuỳ chỉnh ngưỡng detect text
            # rec_batch_num=6,      # Batch size cho recognition
        )
        print("[OCR] PaddleOCR ready.")

    def read_plate(self, image_path):
        """
        Đọc biển số từ ảnh.
        Trả về dict: {
            'raw_texts': [...],
            'plate': 'cleaned plate string',
            'confidence': float,
            'details': [{'text': ..., 'confidence': ..., 'bbox': ...}, ...]
        }
        """
        if not os.path.exists(image_path):
            return None

        try:
            result = self.ocr.ocr(image_path, cls=True)
        except Exception as e:
            print(f"[OCR] Error reading {image_path}: {e}")
            return None

        if not result or not result[0]:
            return {
                "raw_texts": [],
                "plate": "",
                "confidence": 0.0,
                "details": []
            }

        details = []
        raw_texts = []
        total_conf = 0.0

        for line in result[0]:
            bbox = line[0]
            text = line[1][0]
            conf = line[1][1]
            details.append({
                "text": text,
                "confidence": conf,
                "bbox": bbox
            })
            raw_texts.append(text)
            total_conf += conf

        # Gộp tất cả text
        combined_raw = " ".join(raw_texts)
        plate_cleaned, plate_raw = clean_plate_text(combined_raw)
        avg_conf = total_conf / len(details) if details else 0.0

        return {
            "raw_texts": raw_texts,
            "plate": plate_cleaned,
            "confidence": avg_conf,
            "details": details,
            "raw_combined": plate_raw
        }

    def read_plate_enhanced(self, image_path):
        """
        Đọc biển số với tiền xử lý ảnh (tăng contrast, resize).
        Dùng khi ảnh nhỏ hoặc mờ.
        """
        if not HAS_CV2:
            return self.read_plate(image_path)

        img = cv2.imread(image_path)
        if img is None:
            return self.read_plate(image_path)

        h, w = img.shape[:2]

        # Nếu ảnh quá nhỏ, resize lên
        if w < 100 or h < 30:
            scale = max(100 / w, 30 / h, 2.0)
            img = cv2.resize(img, None, fx=scale, fy=scale,
                             interpolation=cv2.INTER_CUBIC)

        # Convert to grayscale
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

        # CLAHE (tăng contrast cục bộ)
        clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
        enhanced = clahe.apply(gray)

        # Denoise
        denoised = cv2.fastNlMeansDenoising(enhanced, h=10)

        # Threshold (adaptive)
        thresh = cv2.adaptiveThreshold(
            denoised, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
            cv2.THRESH_BINARY, 11, 2
        )

        # Lưu ảnh tạm để PaddleOCR đọc
        tmp_path = image_path + ".enhanced.jpg"
        cv2.imwrite(tmp_path, thresh)

        # Thử đọc ảnh enhanced trước
        result_enhanced = self.read_plate(tmp_path)

        # Đọc ảnh gốc
        result_original = self.read_plate(image_path)

        # Cleanup
        try:
            os.remove(tmp_path)
        except:
            pass

        # Chọn kết quả tốt hơn
        if result_enhanced and result_original:
            if (result_enhanced["confidence"] > result_original["confidence"]
                    and len(result_enhanced["plate"]) >= len(result_original["plate"])):
                return result_enhanced
        
        return result_original if result_original else result_enhanced


# ==============================================================================
# File watcher (polling-based, không cần watchdog)
# ==============================================================================
class PlateWatcher:
    def __init__(self, watch_dir, ocr_engine, output_dir=None,
                 csv_path=None, enhanced=True):
        self.watch_dir = watch_dir
        self.output_dir = output_dir or watch_dir
        self.ocr = ocr_engine
        self.csv_path = csv_path
        self.enhanced = enhanced
        self.processed = set()
        self._init_csv()
        self._load_existing()

    def _init_csv(self):
        """Khởi tạo CSV log."""
        if not self.csv_path:
            return
        if not os.path.exists(self.csv_path):
            with open(self.csv_path, "w", newline="", encoding="utf-8") as f:
                writer = csv.writer(f)
                writer.writerow([
                    "timestamp", "image_file", "plate_number",
                    "confidence", "raw_texts", "source_stream",
                    "frame_number", "tracker_id", "class_label"
                ])

    def _load_existing(self):
        """Load danh sách file đã xử lý (có .txt tương ứng)."""
        os.makedirs(self.output_dir, exist_ok=True)
        for fname in os.listdir(self.output_dir):
            if fname.endswith(".txt") and not fname.startswith("plates_log"):
                img_name = fname.rsplit(".", 1)[0]  # remove .txt
                # Tìm file ảnh tương ứng
                for ext in [".jpg", ".png", ".jpeg"]:
                    if os.path.exists(os.path.join(self.watch_dir, img_name + ext)):
                        self.processed.add(img_name + ext)
                        break
                    # Trường hợp tên file đã có extension
                    if os.path.exists(os.path.join(self.watch_dir, img_name)):
                        self.processed.add(img_name)
                        break

        if self.processed:
            print(f"[OCR] Found {len(self.processed)} already processed files, skipping.")

    def scan_once(self):
        """Quét thư mục 1 lần, OCR tất cả ảnh chưa xử lý."""
        image_files = sorted([
            f for f in os.listdir(self.watch_dir)
            if f.lower().endswith((".jpg", ".jpeg", ".png"))
            and f not in self.processed
            and not f.endswith(".enhanced.jpg")
        ])

        if not image_files:
            return 0

        print(f"[OCR] Found {len(image_files)} new images to process.")
        count = 0
        for fname in image_files:
            fpath = os.path.join(self.watch_dir, fname)
            result = self._process_image(fpath, fname)
            if result:
                count += 1

        return count

    def watch_loop(self, interval=1.0):
        """Watch thư mục liên tục, poll mỗi interval giây."""
        print(f"[OCR] Watching {self.watch_dir} (poll every {interval}s)")
        print(f"[OCR] Press Ctrl+C to stop.")
        print()

        try:
            while True:
                n = self.scan_once()
                if n > 0:
                    print(f"[OCR] Processed {n} new plates. "
                          f"Total: {len(self.processed)}")
                time.sleep(interval)
        except KeyboardInterrupt:
            print(f"\n[OCR] Stopped. Total processed: {len(self.processed)}")

    def _process_image(self, fpath, fname):
        """OCR 1 ảnh, ghi kết quả."""
        # Chờ file ghi xong (tránh đọc file đang ghi dở)
        try:
            size1 = os.path.getsize(fpath)
            time.sleep(0.1)
            size2 = os.path.getsize(fpath)
            if size1 != size2:
                return None  # File đang được ghi
        except:
            return None

        # OCR
        if self.enhanced:
            result = self.ocr.read_plate_enhanced(fpath)
        else:
            result = self.ocr.read_plate(fpath)

        if result is None:
            return None

        plate = result["plate"]
        conf = result["confidence"]
        raw = result.get("raw_combined", " ".join(result["raw_texts"]))

        # Parse metadata from filename
        # Format: stream{src}_frame{num}_id{tracker}_{label}_conf{c}.jpg
        meta = self._parse_filename(fname)

        # Ghi file .txt
        txt_name = os.path.splitext(fname)[0] + ".txt"
        txt_path = os.path.join(self.output_dir, txt_name)
        with open(txt_path, "w", encoding="utf-8") as f:
            f.write(f"plate: {plate}\n")
            f.write(f"confidence: {conf:.4f}\n")
            f.write(f"raw_ocr: {raw}\n")
            f.write(f"image: {fname}\n")
            f.write(f"timestamp: {datetime.now().isoformat()}\n")
            if meta:
                f.write(f"stream: {meta.get('stream', '')}\n")
                f.write(f"frame: {meta.get('frame', '')}\n")
                f.write(f"tracker_id: {meta.get('tracker_id', '')}\n")
                f.write(f"class: {meta.get('label', '')}\n")

        # Log
        status = f"✓ {plate}" if plate else "✗ (no text)"
        print(f"  [{status}] conf={conf:.2f} | {fname}")

        # CSV log
        if self.csv_path:
            with open(self.csv_path, "a", newline="", encoding="utf-8") as f:
                writer = csv.writer(f)
                writer.writerow([
                    datetime.now().isoformat(),
                    fname,
                    plate,
                    f"{conf:.4f}",
                    raw,
                    meta.get("stream", "") if meta else "",
                    meta.get("frame", "") if meta else "",
                    meta.get("tracker_id", "") if meta else "",
                    meta.get("label", "") if meta else ""
                ])

        self.processed.add(fname)
        return result

    @staticmethod
    def _parse_filename(fname):
        """Parse metadata từ filename format của deepstream_crop_plates.py."""
        # stream0_frame123_id5_BSD_conf0.85.jpg
        m = re.match(
            r"stream(\d+)_frame(\d+)_id(\d+)_(\w+)_conf([\d.]+)",
            fname
        )
        if m:
            return {
                "stream": m.group(1),
                "frame": m.group(2),
                "tracker_id": m.group(3),
                "label": m.group(4),
                "det_conf": m.group(5)
            }
        return None


# ==============================================================================
# Main
# ==============================================================================
def main():
    parser = argparse.ArgumentParser(description="License Plate OCR Service (PaddleOCR)")
    parser.add_argument("watch_dir", nargs="?", default="plates",
                        help="Directory to watch for plate images (default: plates/)")
    parser.add_argument("--once", action="store_true",
                        help="Scan once and exit (don't watch)")
    parser.add_argument("--cpu", action="store_true",
                        help="Use CPU instead of GPU")
    parser.add_argument("--output-dir", type=str, default=None,
                        help="Directory to save .txt results (default: same as watch_dir)")
    parser.add_argument("--csv", type=str, default="plates_log.csv",
                        help="CSV log file path (default: plates_log.csv)")
    parser.add_argument("--no-csv", action="store_true",
                        help="Don't write CSV log")
    parser.add_argument("--lang", type=str, default="en",
                        help="OCR language: en, ch, vi, etc.")
    parser.add_argument("--interval", type=float, default=1.0,
                        help="Watch poll interval in seconds (default: 1.0)")
    parser.add_argument("--no-enhance", action="store_true",
                        help="Skip image preprocessing/enhancement")
    args = parser.parse_args()

    # Resolve paths
    watch_dir = os.path.abspath(args.watch_dir)
    os.makedirs(watch_dir, exist_ok=True)

    output_dir = os.path.abspath(args.output_dir) if args.output_dir else watch_dir
    os.makedirs(output_dir, exist_ok=True)

    csv_path = None
    if not args.no_csv:
        csv_path = os.path.abspath(args.csv)

    print("=" * 60)
    print("  License Plate OCR Service (PaddleOCR)")
    print("=" * 60)
    print(f"  Watch dir   : {watch_dir}")
    print(f"  Output dir  : {output_dir}")
    print(f"  CSV log     : {csv_path or 'disabled'}")
    print(f"  Mode        : {'Once' if args.once else 'Watch'}")
    print(f"  Device      : {'CPU' if args.cpu else 'GPU'}")
    print(f"  Language    : {args.lang}")
    print(f"  Enhancement : {'OFF' if args.no_enhance else 'ON'}")
    print("=" * 60)

    # Init OCR
    use_gpu = not args.cpu
    ocr_engine = PlateOCR(use_gpu=use_gpu, lang=args.lang)

    # Init watcher
    watcher = PlateWatcher(
        watch_dir=watch_dir,
        ocr_engine=ocr_engine,
        output_dir=output_dir,
        csv_path=csv_path,
        enhanced=not args.no_enhance
    )

    if args.once:
        n = watcher.scan_once()
        print(f"\n[OCR] Done. Processed {n} images.")
    else:
        watcher.watch_loop(interval=args.interval)


if __name__ == "__main__":
    main()
