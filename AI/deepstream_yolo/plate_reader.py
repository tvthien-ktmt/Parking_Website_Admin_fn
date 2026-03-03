#!/usr/bin/env python3
"""
Hệ thống nhận diện biển số xe vào/ra (Gate System)
===================================================
TRT YOLOv8 detect biển số + PaddleOCR đọc biển (async thread).
Detection loop chạy full speed (~25-30 FPS trên Jetson Orin).
OCR chạy thread riêng → không block detection.

Chạy:
    python3 plate_reader.py                           # Mặc định từ config
    python3 plate_reader.py --source rtsp://...        # Chỉ định cam
    python3 plate_reader.py --gate-mode                # Gate mode: phản hồi nhanh
    python3 plate_reader.py --webhook http://server/api # Gửi kết quả qua HTTP
    python3 plate_reader.py --no-display               # Headless
"""

import sys
import os
import time
import argparse
import re
import csv
import json
import threading
import configparser
from queue import Queue, Empty
from datetime import datetime
from collections import deque
from urllib.parse import unquote

import numpy as np
import cv2

# ==============================================================================
# TensorRT
# ==============================================================================
try:
    import tensorrt as trt
    import pycuda.driver as cuda
    import pycuda.autoinit  # noqa: F401
    HAS_TRT = True
except ImportError:
    HAS_TRT = False
    print("[WARN] TensorRT / PyCUDA not found.")
    print("       Cài PyCUDA: pip3 install pycuda")
    print("       Hoặc: sudo apt-get install python3-pycuda")
    print("       TensorRT thường có sẵn trên Jetson, thử: python3 -c 'import tensorrt'")

try:
    import onnxruntime as ort
    HAS_ORT = True
except ImportError:
    HAS_ORT = False

# ==============================================================================
# PaddleOCR
# ==============================================================================
try:
    from paddleocr import PaddleOCR
    HAS_PADDLE = True
except ImportError:
    HAS_PADDLE = False
    print("[WARN] PaddleOCR not found. Crop-only mode (no OCR).")
    print("       Install: pip3 install paddleocr paddlepaddle")

# ==============================================================================
# Config
# ==============================================================================
NUM_CLASSES = 2
LABELS = ["BSD", "BSV"]
INPUT_SIZE = 640
CONF_THRESHOLD = 0.25
NMS_IOU_THRESHOLD = 0.45
MIN_BOX_W = 50
MIN_BOX_H = 20
SKIP_INTERVAL_SEC = 2
OUTPUT_FOLDER = "plates"
BESTSHOT_BUFFER_SEC = 1.5     # Buffer 1.5s cho gate mode (nhanh hơn)
GLOBAL_PLATE_COOLDOWN = 300   # Cùng số biển → bỏ qua 5 phút
MIN_OCR_CONF = 0.5            # OCR confidence tối thiểu để ghi nhận
MAX_CROPS_PER_TRACKER = 2     # Tối đa 2 crop/tracker (phòng spam)
OCR_QUEUE_SIZE = 8            # Max queue cho OCR worker thread


# ==============================================================================
# YOLOv8 TensorRT Engine (hỗ trợ cả TRT 8.x và 10.x)
# ==============================================================================

def _trt_version():
    """Return TensorRT major version."""
    ver = getattr(trt, "__version__", "0.0.0")
    return int(ver.split(".")[0])


def _np_dtype(trt_dtype):
    """Convert TensorRT dtype to numpy dtype (works on TRT 8 & 10)."""
    try:
        return trt.nptype(trt_dtype)
    except Exception:
        _map = {
            trt.float32: np.float32,
            trt.float16: np.float16,
            trt.int32: np.int32,
            trt.int8: np.int8,
            trt.bool: np.bool_,
        }
        return _map.get(trt_dtype, np.float32)


class YoloV8TRT:
    """Load best.engine (TensorRT) và chạy inference YOLOv8.
    Tự detect TRT 8.x (binding API) hay TRT 10.x (tensor API)."""

    def __init__(self, engine_path):
        if not HAS_TRT:
            raise RuntimeError("TensorRT not available")
        if not os.path.exists(engine_path):
            raise FileNotFoundError(f"Engine not found: {engine_path}")

        self.trt_ver = _trt_version()
        self.logger = trt.Logger(trt.Logger.WARNING)
        print(f"[TRT] TensorRT {trt.__version__} (major={self.trt_ver})")
        print(f"[TRT] Loading engine: {engine_path}")

        with open(engine_path, "rb") as f:
            runtime = trt.Runtime(self.logger)
            self.engine = runtime.deserialize_cuda_engine(f.read())

        if self.engine is None:
            raise RuntimeError("Failed to load TRT engine")

        self.context = self.engine.create_execution_context()

        # Allocate buffers
        self.inputs = []
        self.outputs = []
        self.bindings = []   # only used for TRT 8.x
        self.stream = cuda.Stream()

        if self.trt_ver >= 10:
            self._setup_trt10()
        else:
            self._setup_trt8()

        print("[TRT] Engine ready.")

    # ---------- TRT 10.x (tensor API) ----------
    def _setup_trt10(self):
        num_io = self.engine.num_io_tensors
        for i in range(num_io):
            name = self.engine.get_tensor_name(i)
            dtype = _np_dtype(self.engine.get_tensor_dtype(name))
            shape = tuple(self.engine.get_tensor_shape(name))
            size = int(np.prod(shape))
            host_mem = cuda.pagelocked_empty(size, dtype)
            device_mem = cuda.mem_alloc(host_mem.nbytes)

            # TRT 10: set address on context
            self.context.set_tensor_address(name, int(device_mem))

            mode = self.engine.get_tensor_mode(name)
            if mode == trt.TensorIOMode.INPUT:
                self.inputs.append({"host": host_mem, "device": device_mem,
                                    "shape": shape, "name": name})
                print(f"[TRT] Input  '{name}': {shape} {dtype.__name__}")
            else:
                self.outputs.append({"host": host_mem, "device": device_mem,
                                     "shape": shape, "name": name})
                print(f"[TRT] Output '{name}': {shape} {dtype.__name__}")

    # ---------- TRT 8.x (binding API) ----------
    def _setup_trt8(self):
        for i in range(self.engine.num_bindings):
            name = self.engine.get_binding_name(i)
            dtype = _np_dtype(self.engine.get_binding_dtype(i))
            shape = tuple(self.engine.get_binding_shape(i))
            size = int(np.prod(shape))
            host_mem = cuda.pagelocked_empty(size, dtype)
            device_mem = cuda.mem_alloc(host_mem.nbytes)
            self.bindings.append(int(device_mem))

            if self.engine.binding_is_input(i):
                self.inputs.append({"host": host_mem, "device": device_mem,
                                    "shape": shape, "name": name})
                print(f"[TRT] Input  '{name}': {shape} {dtype.__name__}")
            else:
                self.outputs.append({"host": host_mem, "device": device_mem,
                                     "shape": shape, "name": name})
                print(f"[TRT] Output '{name}': {shape} {dtype.__name__}")

    def infer(self, img_preprocessed):
        """
        Chạy inference.
        img_preprocessed: numpy array [1, 3, 640, 640] float32
        Returns: raw output numpy array
        """
        np.copyto(self.inputs[0]["host"], img_preprocessed.ravel())
        cuda.memcpy_htod_async(self.inputs[0]["device"],
                               self.inputs[0]["host"], self.stream)

        if self.trt_ver >= 10:
            self.context.execute_async_v3(stream_handle=self.stream.handle)
        else:
            self.context.execute_async_v2(bindings=self.bindings,
                                          stream_handle=self.stream.handle)

        for out in self.outputs:
            cuda.memcpy_dtoh_async(out["host"], out["device"], self.stream)
        self.stream.synchronize()

        return self.outputs[0]["host"].reshape(self.outputs[0]["shape"])


# ==============================================================================
# YOLOv8 Preprocessing & Postprocessing (khớp với C++ parser)
# ==============================================================================
def preprocess(frame, input_size=640):
    """
    Letterbox resize + normalize.
    Giống deepstream: maintain-aspect-ratio=1, symmetric-padding=1
    net-scale-factor=0.00392156862745098 (= 1/255)
    """
    h, w = frame.shape[:2]
    scale = min(input_size / w, input_size / h)
    nw = int(w * scale)
    nh = int(h * scale)

    resized = cv2.resize(frame, (nw, nh), interpolation=cv2.INTER_LINEAR)

    # Pad (symmetric)
    pad_w = (input_size - nw) // 2
    pad_h = (input_size - nh) // 2
    padded = np.full((input_size, input_size, 3), 114, dtype=np.uint8)
    padded[pad_h:pad_h + nh, pad_w:pad_w + nw] = resized

    # Normalize: BGR -> RGB, /255, NCHW
    blob = padded[:, :, ::-1].astype(np.float32) / 255.0
    blob = blob.transpose(2, 0, 1)[np.newaxis, ...]  # [1, 3, 640, 640]

    return blob, scale, pad_w, pad_h


def postprocess(output, scale, pad_w, pad_h, orig_w, orig_h,
                conf_thresh=CONF_THRESHOLD, iou_thresh=NMS_IOU_THRESHOLD):
    """
    Parse YOLOv8 output [1, 6, 8400] → list of (x1, y1, x2, y2, conf, class_id)
    Logic 100% giống C++ parser NvDsInferParseYoloV8.
    """
    if len(output.shape) == 3:
        output = output[0]

    dim0, dim1 = output.shape
    if dim0 == 4 + NUM_CLASSES:
        boxes_cxcywh = output[:4, :]
        class_scores = output[4:, :]
    elif dim1 == 4 + NUM_CLASSES:
        boxes_cxcywh = output[:, :4].T
        class_scores = output[:, 4:].T
    else:
        boxes_cxcywh = output[:4, :]
        class_scores = output[4:, :]

    class_ids = np.argmax(class_scores, axis=0)
    confidences = np.max(class_scores, axis=0)

    mask = confidences >= conf_thresh
    if not np.any(mask):
        return []

    boxes_cxcywh = boxes_cxcywh[:, mask]
    class_ids = class_ids[mask]
    confidences = confidences[mask]

    cx, cy, w, h = boxes_cxcywh[0], boxes_cxcywh[1], boxes_cxcywh[2], boxes_cxcywh[3]

    if np.all(cx <= 1.0) and np.all(cy <= 1.0):
        cx, cy, w, h = cx * INPUT_SIZE, cy * INPUT_SIZE, w * INPUT_SIZE, h * INPUT_SIZE

    x1 = (cx - w / 2 - pad_w) / scale
    y1 = (cy - h / 2 - pad_h) / scale
    x2 = (cx + w / 2 - pad_w) / scale
    y2 = (cy + h / 2 - pad_h) / scale

    x1 = np.clip(x1, 0, orig_w)
    y1 = np.clip(y1, 0, orig_h)
    x2 = np.clip(x2, 0, orig_w)
    y2 = np.clip(y2, 0, orig_h)

    boxes_for_nms = np.stack([x1, y1, x2 - x1, y2 - y1], axis=1).tolist()
    indices = cv2.dnn.NMSBoxes(boxes_for_nms, confidences.tolist(),
                                conf_thresh, iou_thresh)

    results = []
    if len(indices) > 0:
        if isinstance(indices[0], (list, np.ndarray)):
            indices = [i[0] for i in indices]
        for idx in indices:
            bx1, by1, bx2, by2 = int(x1[idx]), int(y1[idx]), int(x2[idx]), int(y2[idx])
            if (bx2 - bx1) >= MIN_BOX_W and (by2 - by1) >= MIN_BOX_H:
                cid = int(class_ids[idx])
                results.append({
                    "x1": bx1, "y1": by1, "x2": bx2, "y2": by2,
                    "confidence": float(confidences[idx]),
                    "class_id": cid,
                    "label": LABELS[cid] if cid < len(LABELS) else f"cls{cid}"
                })
    return results


# ==============================================================================
# Simple Tracker (IoU-based)
# ==============================================================================
class SimpleTracker:
    def __init__(self, iou_threshold=0.3, max_age=30):
        self.tracks = {}
        self.next_id = 0
        self.iou_threshold = iou_threshold
        self.max_age = max_age

    def update(self, detections):
        if not detections:
            to_del = [t for t in self.tracks if self._age(t) > self.max_age]
            for t in to_del:
                del self.tracks[t]
            return detections

        det_boxes = [(d["x1"], d["y1"], d["x2"], d["y2"]) for d in detections]
        track_ids = list(self.tracks.keys())
        track_boxes = [self.tracks[t]["bbox"] for t in track_ids]

        matched_det, matched_trk = set(), set()
        if track_boxes:
            iou_matrix = self._compute_iou_matrix(det_boxes, track_boxes)
            for _ in range(min(len(det_boxes), len(track_boxes))):
                if iou_matrix.max() < self.iou_threshold:
                    break
                di, ti = np.unravel_index(iou_matrix.argmax(), iou_matrix.shape)
                detections[di]["tracker_id"] = track_ids[ti]
                self.tracks[track_ids[ti]]["bbox"] = det_boxes[di]
                self.tracks[track_ids[ti]]["age"] = 0
                matched_det.add(di)
                matched_trk.add(ti)
                iou_matrix[di, :] = -1
                iou_matrix[:, ti] = -1

        for di in range(len(detections)):
            if di not in matched_det:
                tid = self.next_id
                self.next_id += 1
                detections[di]["tracker_id"] = tid
                self.tracks[tid] = {"bbox": det_boxes[di], "age": 0}

        to_del = []
        for ti_idx, tid in enumerate(track_ids):
            if ti_idx not in matched_trk:
                self.tracks[tid]["age"] += 1
                if self.tracks[tid]["age"] > self.max_age:
                    to_del.append(tid)
        for tid in to_del:
            del self.tracks[tid]

        return detections

    def _age(self, tid):
        self.tracks[tid]["age"] += 1
        return self.tracks[tid]["age"]

    @staticmethod
    def _compute_iou_matrix(boxes_a, boxes_b):
        a = np.array(boxes_a, dtype=np.float32)
        b = np.array(boxes_b, dtype=np.float32)
        m, n = len(a), len(b)
        iou = np.zeros((m, n), dtype=np.float32)
        for i in range(m):
            for j in range(n):
                xi1 = max(a[i, 0], b[j, 0])
                yi1 = max(a[i, 1], b[j, 1])
                xi2 = min(a[i, 2], b[j, 2])
                yi2 = min(a[i, 3], b[j, 3])
                inter = max(0, xi2 - xi1) * max(0, yi2 - yi1)
                area_a = (a[i, 2] - a[i, 0]) * (a[i, 3] - a[i, 1])
                area_b = (b[j, 2] - b[j, 0]) * (b[j, 3] - b[j, 1])
                union = area_a + area_b - inter
                iou[i, j] = inter / union if union > 0 else 0
        return iou


# ==============================================================================
# OCR — PaddleOCR
# ==============================================================================
VN_PLATE_PATTERN = re.compile(
    r"(\d{2}[A-Z]\d?)"
    r"[-.\s]?"
    r"(\d{3,5})"
    r"[.\s]?"
    r"(\d{0,2})"
)

CHAR_FIXES = {
    "O": "0", "o": "0", "I": "1", "l": "1", "|": "1",
    "S": "5", "s": "5", "G": "6", "g": "9", "D": "0",
    "B": "8",
}


def clean_plate_text(raw_text):
    text = raw_text.strip().upper()
    text = re.sub(r"\s+", " ", text)
    fixed = ""
    for ch in text:
        if ch in CHAR_FIXES and not ch.isalpha():
            fixed += CHAR_FIXES[ch]
        else:
            fixed += ch
    stripped = re.sub(r"[^A-Z0-9]", "", fixed)
    match = VN_PLATE_PATTERN.search(stripped)
    if match:
        parts = [p for p in match.groups() if p]
        plate = "-".join(parts[:2])
        if len(parts) > 2 and parts[2]:
            plate += "." + parts[2]
        return plate, text
    cleaned = re.sub(r"[^A-Z0-9\-.]", "", fixed)
    return cleaned if cleaned else text, text


class PlateOCR:
    def __init__(self, use_gpu=True, lang="en"):
        if not HAS_PADDLE:
            self.ocr = None
            return
        print(f"[OCR] Initializing PaddleOCR (GPU={use_gpu}, lang={lang})...")
        self.ocr = PaddleOCR(
            use_angle_cls=True, lang=lang, use_gpu=use_gpu, show_log=False
        )
        print("[OCR] PaddleOCR ready.")

    def read_plate(self, image):
        if self.ocr is None:
            return {"plate": "", "confidence": 0, "raw": ""}
        try:
            result = self.ocr.ocr(image, cls=True)
        except Exception as e:
            print(f"[OCR] Error: {e}")
            return {"plate": "", "confidence": 0, "raw": ""}
        if not result or not result[0]:
            return {"plate": "", "confidence": 0, "raw": ""}
        texts, total_conf = [], 0
        for line in result[0]:
            texts.append(line[1][0])
            total_conf += line[1][1]
        raw = " ".join(texts)
        plate, _ = clean_plate_text(raw)
        return {"plate": plate, "confidence": total_conf / len(result[0]), "raw": raw}

    def read_plate_enhanced(self, image):
        if self.ocr is None:
            return {"plate": "", "confidence": 0, "raw": ""}
        img = cv2.imread(image) if isinstance(image, str) else image.copy()
        if img is None:
            return self.read_plate(image)
        h, w = img.shape[:2]
        if w < 100 or h < 30:
            s = max(100 / w, 30 / h, 2.0)
            img = cv2.resize(img, None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC)
        result_orig = self.read_plate(img)

        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
        enhanced = clahe.apply(gray)
        enhanced_bgr = cv2.cvtColor(enhanced, cv2.COLOR_GRAY2BGR)
        result_enh = self.read_plate(enhanced_bgr)

        if (result_enh["confidence"] > result_orig["confidence"]
                and len(result_enh["plate"]) >= len(result_orig["plate"])):
            return result_enh
        return result_orig


# ==============================================================================
# Async OCR Worker (chạy thread riêng, KHÔNG block detection loop)
# ==============================================================================
class OCRWorker:
    """OCR chạy trên thread riêng.
    Main loop đẩy crop vào queue → OCR worker xử lý → callback kết quả."""

    def __init__(self, ocr_engine, callback, max_queue=OCR_QUEUE_SIZE):
        self.ocr_engine = ocr_engine
        self.callback = callback
        self.queue = Queue(maxsize=max_queue)
        self.running = True
        self.thread = threading.Thread(target=self._worker, daemon=True)
        self.thread.start()
        self.processing = False
        self.total_processed = 0
        self.avg_ms = 0
        print(f"[OCR] Worker thread started (queue={max_queue})")

    def submit(self, crop, tid, conf, label, fpath):
        """Đẩy crop vào queue (non-blocking). Nếu queue đầy → bỏ qua."""
        try:
            self.queue.put_nowait({
                "crop": crop, "tid": tid, "conf": conf,
                "label": label, "fpath": fpath, "time": time.time()
            })
            return True
        except Exception:
            return False

    def _worker(self):
        while self.running:
            try:
                item = self.queue.get(timeout=0.5)
            except Empty:
                continue

            self.processing = True
            t0 = time.time()

            try:
                if self.ocr_engine:
                    result = self.ocr_engine.read_plate_enhanced(item["crop"])
                else:
                    result = {"plate": "", "confidence": 0, "raw": ""}

                elapsed_ms = (time.time() - t0) * 1000
                self.total_processed += 1
                self.avg_ms = (self.avg_ms * (self.total_processed - 1) + elapsed_ms) / self.total_processed

                self.callback({
                    "plate": result["plate"],
                    "ocr_conf": result["confidence"],
                    "raw": result["raw"],
                    "det_conf": item["conf"],
                    "label": item["label"],
                    "tid": item["tid"],
                    "fpath": item["fpath"],
                    "ocr_ms": elapsed_ms,
                })
            except Exception as e:
                print(f"[OCR] Worker error: {e}")

            self.processing = False
            self.queue.task_done()

    def stop(self):
        self.running = False
        self.thread.join(timeout=3)

    @property
    def pending(self):
        return self.queue.qsize()


# ==============================================================================
# Gate System Callback (barrier control)
# ==============================================================================
def gate_callback_factory(csv_logger, output_dir, plate_seen,
                          plate_cooldown, min_ocr_conf,
                          webhook_url=None, results_deque=None):
    """
    Tạo callback function cho OCR worker.
    Khi OCR xong → log CSV, ghi file, gửi webhook (nếu có), trigger barrier.
    """
    try:
        import urllib.request
        HAS_URLLIB = True
    except ImportError:
        HAS_URLLIB = False

    def on_plate_result(result):
        plate = result["plate"]
        ocr_conf = result["ocr_conf"]
        raw = result["raw"]
        det_conf = result["det_conf"]
        label = result["label"]
        tid = result["tid"]
        fpath = result["fpath"]
        ocr_ms = result["ocr_ms"]
        now = time.time()
        fname = os.path.basename(fpath)

        # Đẩy vào deque cho display
        if results_deque is not None:
            results_deque.append(result)

        # 1) OCR conf quá thấp
        if plate and ocr_conf < min_ocr_conf:
            print(f"  [?  {plate}] {label} det={det_conf:.2f} ocr={ocr_conf:.2f} ({ocr_ms:.0f}ms) -> low conf")
            return

        # 2) Cùng biển đã thấy gần đây → skip
        if plate and plate in plate_seen:
            if now - plate_seen[plate] < plate_cooldown:
                print(f"  [SKIP] {plate} da ghi {int(now - plate_seen[plate])}s truoc")
                return

        # 3) Ghi nhận!
        if plate:
            plate_seen[plate] = now

            # Ghi .txt
            txt_path = os.path.splitext(fpath)[0] + ".txt"
            with open(txt_path, "w", encoding="utf-8") as f:
                f.write(f"plate: {plate}\n")
                f.write(f"confidence: {ocr_conf:.4f}\n")
                f.write(f"raw_ocr: {raw}\n")
                f.write(f"class: {label}\n")
                f.write(f"tracker_id: {tid}\n")
                f.write(f"det_confidence: {det_conf:.4f}\n")
                f.write(f"ocr_time_ms: {ocr_ms:.0f}\n")
                f.write(f"timestamp: {datetime.now().isoformat()}\n")

            # CSV
            csv_logger.log(fname, plate, ocr_conf, raw, label, tid, det_conf)

            print(f"  [OK {plate}] {label} det={det_conf:.2f} ocr={ocr_conf:.2f} ({ocr_ms:.0f}ms)")

            # Webhook (gửi HTTP POST cho barrier controller)
            if webhook_url and HAS_URLLIB:
                try:
                    data = json.dumps({
                        "plate": plate, "confidence": ocr_conf,
                        "class": label, "timestamp": datetime.now().isoformat(),
                        "action": "open_gate"
                    }).encode("utf-8")
                    req = urllib.request.Request(
                        webhook_url, data=data,
                        headers={"Content-Type": "application/json"}
                    )
                    urllib.request.urlopen(req, timeout=2)
                    print(f"  [GATE] Webhook sent -> {webhook_url}")
                except Exception as e:
                    print(f"  [GATE] Webhook error: {e}")
        else:
            print(f"  [X no-text] {label} det={det_conf:.2f} ({ocr_ms:.0f}ms)")

    return on_plate_result


# ==============================================================================
# RTSP Reader (OpenCV GStreamer backend on Jetson)
# ==============================================================================
class RTSPReader:
    def __init__(self, uri, width=1280, height=720):
        self.uri = uri
        self.width = width
        self.height = height
        self.cap = None
        self.frame = None
        self.running = False
        self.lock = threading.Lock()
        self._backend = None        # Lưu backend đã connect thành công
        self._gst_pipeline = None   # Lưu GStreamer pipeline nếu dùng

    @staticmethod
    def _parse_rtsp_uri(uri):
        """Tách user/password/host từ RTSP URI (xử lý @ và %40 trong password)."""
        import re as _re
        from urllib.parse import unquote as _unquote
        m = _re.match(r"rtsp://([^:]+):(.+)@(\d+\.\d+\.\d+\.\d+)(:\d+)?(/.+)?", uri)
        if m:
            user = m.group(1)
            passwd_raw = m.group(2)           # có thể chứa %40
            passwd_decoded = _unquote(passwd_raw)  # %40 → @
            host = m.group(3)
            port = m.group(4) or ":554"
            path = m.group(5) or ""
            base = f"rtsp://{host}{port}{path}"
            return user, passwd_decoded, base
        return None, None, uri

    def _try_open(self):
        """Thử mở camera: GStreamer HW → GStreamer SW → FFMPEG TCP → auto."""
        user, passwd, base_uri = self._parse_rtsp_uri(self.uri)

        if user and passwd:
            # GStreamer: password thật (decoded), truyền qua user-id/user-pw
            gst_auth = f'user-id="{user}" user-pw="{passwd}"'
            gst_location = base_uri
            # FFMPEG: cần URL-encode @ thành %40 trong URI
            from urllib.parse import quote as _quote
            passwd_encoded = _quote(passwd, safe="")
            ffmpeg_uri = f"rtsp://{user}:{passwd_encoded}@{base_uri[7:]}"
        else:
            gst_auth = ""
            gst_location = self.uri
            ffmpeg_uri = self.uri

        print(f"[CAM] RTSP target: {base_uri}")
        if user:
            print(f"[CAM] Auth: user={user}, password={'*' * len(passwd)}")

        # 1) GStreamer HW decode (Jetson nvv4l2decoder) + TCP
        gst_hw = (
            f'rtspsrc location="{gst_location}" {gst_auth} '
            f"latency=100 protocols=tcp drop-on-latency=true ! "
            f"rtph264depay ! h264parse ! nvv4l2decoder ! "
            f"nvvidconv ! video/x-raw,format=BGRx,width={self.width},height={self.height} ! "
            f"videoconvert ! video/x-raw,format=BGR ! appsink drop=1 sync=false"
        )
        print("[CAM] Trying GStreamer HW decode (TCP)...")
        cap = cv2.VideoCapture(gst_hw, cv2.CAP_GSTREAMER)
        if cap.isOpened():
            ret, _ = cap.read()
            if ret:
                self._backend = cv2.CAP_GSTREAMER
                self._gst_pipeline = gst_hw
                print("[CAM] >>> GStreamer HW decode OK! (best performance)")
                return cap
            cap.release()

        # 2) GStreamer HW decode + UDP (fallback)
        gst_hw_udp = (
            f'rtspsrc location="{gst_location}" {gst_auth} '
            f"latency=200 drop-on-latency=true ! "
            f"rtph264depay ! h264parse ! nvv4l2decoder ! "
            f"nvvidconv ! video/x-raw,format=BGRx,width={self.width},height={self.height} ! "
            f"videoconvert ! video/x-raw,format=BGR ! appsink drop=1 sync=false"
        )
        print("[CAM] Trying GStreamer HW decode (UDP)...")
        cap = cv2.VideoCapture(gst_hw_udp, cv2.CAP_GSTREAMER)
        if cap.isOpened():
            ret, _ = cap.read()
            if ret:
                self._backend = cv2.CAP_GSTREAMER
                self._gst_pipeline = gst_hw_udp
                print("[CAM] >>> GStreamer HW decode (UDP) OK!")
                return cap
            cap.release()

        # 3) GStreamer SW decode
        gst_sw = (
            f'rtspsrc location="{gst_location}" {gst_auth} '
            f"latency=200 protocols=tcp ! "
            f"rtph264depay ! avdec_h264 ! videoconvert ! "
            f"video/x-raw,format=BGR ! appsink drop=1 sync=false"
        )
        print("[CAM] GStreamer HW failed, trying SW decode...")
        cap = cv2.VideoCapture(gst_sw, cv2.CAP_GSTREAMER)
        if cap.isOpened():
            ret, _ = cap.read()
            if ret:
                self._backend = cv2.CAP_GSTREAMER
                self._gst_pipeline = gst_sw
                print("[CAM] >>> GStreamer SW decode OK!")
                return cap
            cap.release()

        # 4) FFMPEG TCP
        print("[CAM] GStreamer failed, trying FFMPEG (TCP)...")
        os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = "rtsp_transport;tcp|stimeout;5000000"
        cap = cv2.VideoCapture(ffmpeg_uri, cv2.CAP_FFMPEG)
        if cap.isOpened():
            self._backend = cv2.CAP_FFMPEG
            self._gst_pipeline = None
            self.uri = ffmpeg_uri
            print("[CAM] >>> FFMPEG TCP (may have frame drops)")
            return cap

        # 5) Auto
        print("[CAM] FFMPEG failed, trying auto...")
        cap = cv2.VideoCapture(ffmpeg_uri)
        if cap.isOpened():
            self._backend = None
            self._gst_pipeline = None
            self.uri = ffmpeg_uri
            return cap

        return None

    def start(self):
        self.cap = self._try_open()
        if self.cap is None or not self.cap.isOpened():
            sys.exit(f"[ERROR] Cannot open: {self.uri}")

        backend_name = "GStreamer" if self._backend == cv2.CAP_GSTREAMER else \
                       "FFMPEG-TCP" if self._backend == cv2.CAP_FFMPEG else "auto"
        print(f"[CAM] Connected ({backend_name}): {self.uri}")
        self.running = True
        self.thread = threading.Thread(target=self._reader_loop, daemon=True)
        self.thread.start()

    def _reader_loop(self):
        last_good_time = time.time()
        STREAM_TIMEOUT = 10    # 10s không có frame mới → reconnect thật
        RECONNECT_DELAY = 3
        logged_warning = False

        while self.running:
            ret, frame = self.cap.read()
            if not ret:
                elapsed_no_frame = time.time() - last_good_time
                if elapsed_no_frame < STREAM_TIMEOUT:
                    # FFMPEG hay drop frame do jitter → bỏ qua im lặng
                    time.sleep(0.05)
                    continue

                # Thật sự mất kết nối
                print(f"[CAM] No frame for {elapsed_no_frame:.0f}s, reconnecting...")
                try:
                    self.cap.release()
                except Exception:
                    pass
                time.sleep(RECONNECT_DELAY)

                # Reconnect đúng backend đã hoạt động
                if self._gst_pipeline:
                    self.cap = cv2.VideoCapture(self._gst_pipeline, cv2.CAP_GSTREAMER)
                elif self._backend == cv2.CAP_FFMPEG:
                    os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = "rtsp_transport;tcp"
                    self.cap = cv2.VideoCapture(self.uri, cv2.CAP_FFMPEG)
                else:
                    self.cap = cv2.VideoCapture(self.uri)

                if self.cap.isOpened():
                    print("[CAM] Reconnected OK")
                    last_good_time = time.time()
                else:
                    print("[CAM] Reconnect failed, retrying...")
                logged_warning = False
                continue

            last_good_time = time.time()
            with self.lock:
                self.frame = frame

    def read(self):
        with self.lock:
            return self.frame.copy() if self.frame is not None else None

    def stop(self):
        self.running = False
        if self.cap:
            self.cap.release()


# ==============================================================================
# CSV Logger
# ==============================================================================
class CSVLogger:
    def __init__(self, path):
        self.path = path
        if not os.path.exists(path):
            with open(path, "w", newline="", encoding="utf-8") as f:
                csv.writer(f).writerow([
                    "timestamp", "image_file", "plate_number", "confidence",
                    "raw_ocr", "class", "tracker_id", "det_confidence"
                ])

    def log(self, fname, plate, ocr_conf, raw, label, tracker_id, det_conf):
        with open(self.path, "a", newline="", encoding="utf-8") as f:
            csv.writer(f).writerow([
                datetime.now().isoformat(), fname, plate,
                f"{ocr_conf:.4f}", raw, label, tracker_id, f"{det_conf:.4f}"
            ])


# ==============================================================================
# Main Loop
# ==============================================================================
def parse_app_config(config_path):
    if not os.path.exists(config_path):
        return {}
    cfg = configparser.RawConfigParser()
    cfg.read(config_path)
    s = {}
    if cfg.has_section("source0"):
        s["uri"] = cfg.get("source0", "uri", fallback="")
    if cfg.has_section("img-save"):
        s["output_folder"] = cfg.get("img-save", "output-folder-path", fallback="plates")
        s["skip_sec"] = cfg.getint("img-save", "second-to-skip-interval", fallback=2)
        s["min_conf"] = cfg.getfloat("img-save", "min-confidence", fallback=0.3)
        s["min_w"] = cfg.getint("img-save", "min-box-width", fallback=50)
        s["min_h"] = cfg.getint("img-save", "min-box-height", fallback=20)
    return s


def main():
    parser = argparse.ArgumentParser(description="Gate System - License Plate Detection + OCR")
    parser.add_argument("-c", "--config", default="deepstream_app_config.txt",
                        help="Path to deepstream_app_config.txt")
    parser.add_argument("--engine", default="best.engine",
                        help="Path to TensorRT engine file")
    parser.add_argument("--source", default=None,
                        help="RTSP URI hoac video file (override config)")
    parser.add_argument("--no-display", action="store_true",
                        help="Khong hien thi (headless)")
    parser.add_argument("--no-ocr", action="store_true",
                        help="Chi crop, khong chay OCR")
    parser.add_argument("--cpu-ocr", action="store_true",
                        help="Chay OCR tren CPU")
    parser.add_argument("--output-dir", default=None,
                        help="Output folder cho anh crop")
    parser.add_argument("--csv", default="plates_log.csv",
                        help="CSV log file")
    parser.add_argument("--conf", type=float, default=None,
                        help="Confidence threshold")
    parser.add_argument("--gate-mode", action="store_true",
                        help="Gate mode: phan hoi nhanh (buffer 1s)")
    parser.add_argument("--webhook", default=None,
                        help="HTTP webhook URL gui khi doc duoc bien (barrier controller)")
    parser.add_argument("--roi", default=None,
                        help="ROI zone: x1,y1,x2,y2 (chi detect trong vung nay)")
    args = parser.parse_args()

    # Resolve paths
    script_dir = os.path.dirname(os.path.abspath(__file__))
    os.chdir(script_dir)

    # Parse config
    cfg = parse_app_config(args.config)

    # Source
    source = args.source or cfg.get("uri", "")
    if not source:
        sys.exit("[ERROR] Khong co source! Dung --source rtsp://... hoac sua config.")

    # Settings
    output_dir = args.output_dir or cfg.get("output_folder", OUTPUT_FOLDER)
    conf_thresh = args.conf if args.conf is not None else cfg.get("min_conf", CONF_THRESHOLD)

    os.makedirs(output_dir, exist_ok=True)

    # Engine path
    engine_path = args.engine
    if not os.path.isabs(engine_path):
        engine_path = os.path.join(script_dir, engine_path)

    # Gate mode settings
    if args.gate_mode:
        bestshot_sec_val = 1.0
        plate_cooldown_val = 60
    else:
        bestshot_sec_val = BESTSHOT_BUFFER_SEC
        plate_cooldown_val = GLOBAL_PLATE_COOLDOWN

    # ROI zone
    roi = None
    if args.roi:
        try:
            parts = [int(x.strip()) for x in args.roi.split(",")]
            roi = (parts[0], parts[1], parts[2], parts[3])
        except Exception:
            print(f"[WARN] ROI format sai: {args.roi} -> dung full frame")

    print("=" * 60)
    print("  Gate System - License Plate Detection + OCR")
    print("  TensorRT + OpenCV + PaddleOCR (Async)")
    print("=" * 60)
    print(f"  Source     : {source}")
    print(f"  Engine     : {engine_path}")
    print(f"  Classes    : {LABELS}")
    print(f"  Conf       : {conf_thresh}")
    print(f"  Output     : {output_dir}")
    print(f"  Gate mode  : {'ON' if args.gate_mode else 'OFF'}")
    print(f"  Buffer     : {bestshot_sec_val}s")
    print(f"  Cooldown   : {plate_cooldown_val}s")
    print(f"  ROI        : {roi if roi else 'full frame'}")
    print(f"  Webhook    : {args.webhook or 'OFF'}")
    print(f"  OCR        : {'OFF' if args.no_ocr else 'ASYNC (thread rieng)'}")
    print(f"  Display    : {'OFF' if args.no_display else 'ON'}")
    print("=" * 60)

    # Init detector
    if HAS_TRT:
        detector = YoloV8TRT(engine_path)
    else:
        sys.exit("[ERROR] TensorRT required.")

    # Init OCR
    ocr_engine = None
    if not args.no_ocr and HAS_PADDLE:
        ocr_engine = PlateOCR(use_gpu=not args.cpu_ocr)

    # Init tracker
    tracker = SimpleTracker(iou_threshold=0.3, max_age=30)

    # Init CSV logger
    csv_logger = CSVLogger(os.path.join(script_dir, args.csv))

    # ---- Smart Dedup System ----
    bestshot_buffer = {}
    plate_seen = {}
    tracker_saved = {}
    max_per_tracker = MAX_CROPS_PER_TRACKER

    # Recent results deque (cho display)
    recent_plates = deque(maxlen=5)

    # ---- Async OCR Worker ----
    ocr_callback = gate_callback_factory(
        csv_logger, output_dir, plate_seen,
        plate_cooldown_val, MIN_OCR_CONF,
        webhook_url=args.webhook,
        results_deque=recent_plates
    )

    ocr_worker = None
    if ocr_engine and not args.no_ocr:
        ocr_worker = OCRWorker(ocr_engine, ocr_callback)
    elif not args.no_ocr:
        print("[WARN] OCR disabled (PaddleOCR not available)")

    # Init camera
    cam = RTSPReader(source, width=1280, height=720)
    cam.start()
    time.sleep(2)

    print("[INFO] Running... Press 'q' to quit (display), Ctrl+C (headless).")
    print()

    frame_count = 0
    total_plates = 0
    fps_start = time.time()

    try:
        while True:
            frame = cam.read()
            if frame is None:
                time.sleep(0.01)
                continue

            frame_count += 1
            orig_h, orig_w = frame.shape[:2]

            # ---- Preprocess ----
            blob, scale, pad_w, pad_h = preprocess(frame, INPUT_SIZE)

            # ---- Inference ----
            output = detector.infer(blob)

            # ---- Postprocess ----
            detections = postprocess(output, scale, pad_w, pad_h,
                                     orig_w, orig_h, conf_thresh, NMS_IOU_THRESHOLD)

            # ---- Track ----
            detections = tracker.update(detections)

            # ---- ROI filter ----
            if roi:
                rx1, ry1, rx2, ry2 = roi
                detections = [
                    d for d in detections
                    if d["x1"] >= rx1 and d["y1"] >= ry1
                    and d["x2"] <= rx2 and d["y2"] <= ry2
                ]

            # ---- Best-shot buffer + Async OCR ----
            now = time.time()
            for det in detections:
                tid = det.get("tracker_id", -1)
                x1, y1 = det["x1"], det["y1"]
                x2, y2 = det["x2"], det["y2"]
                conf = det["confidence"]
                label = det["label"]

                if tracker_saved.get(tid, 0) >= max_per_tracker:
                    continue

                crop = frame[y1:y2, x1:x2]
                if crop.size == 0:
                    continue

                # Buffer: giữ crop tốt nhất
                if tid not in bestshot_buffer:
                    bestshot_buffer[tid] = {
                        "crop": crop.copy(), "conf": conf, "label": label,
                        "t_start": now, "frame": frame_count,
                    }
                elif conf > bestshot_buffer[tid]["conf"]:
                    bestshot_buffer[tid].update({
                        "crop": crop.copy(), "conf": conf, "label": label,
                        "frame": frame_count,
                    })

            # ---- Flush buffer -> OCR queue (KHONG block) ----
            flush_ids = []
            for tid, buf in bestshot_buffer.items():
                if now - buf["t_start"] >= bestshot_sec_val:
                    flush_ids.append(tid)
            active_tids = {d.get("tracker_id", -1) for d in detections}
            for tid in list(bestshot_buffer.keys()):
                if tid not in active_tids and tid not in flush_ids:
                    flush_ids.append(tid)

            for tid in flush_ids:
                buf = bestshot_buffer.pop(tid, None)
                if buf is None:
                    continue

                crop = buf["crop"]
                conf = buf["conf"]
                label = buf["label"]

                # Lưu ảnh
                ts = datetime.now().strftime("%H%M%S")
                fname = f"plate_{ts}_id{tid}_{label}_conf{conf:.2f}.jpg"
                fpath = os.path.join(output_dir, fname)
                cv2.imwrite(fpath, crop)
                total_plates += 1
                tracker_saved[tid] = tracker_saved.get(tid, 0) + 1

                # Đẩy vào OCR queue (non-blocking!)
                if ocr_worker:
                    if not ocr_worker.submit(crop, tid, conf, label, fpath):
                        print(f"  [BUSY] OCR queue full, skip id={tid}")

            # ---- Dọn dẹp định kỳ ----
            if frame_count % 1000 == 0:
                expired = [p for p, t in plate_seen.items()
                           if now - t > plate_cooldown_val]
                for p in expired:
                    del plate_seen[p]
                dead = [t for t in tracker_saved if t not in tracker.tracks]
                for t in dead:
                    del tracker_saved[t]

            # ---- Display ----
            if not args.no_display:
                disp = frame.copy()

                # Vẽ ROI zone
                if roi:
                    cv2.rectangle(disp, (roi[0], roi[1]), (roi[2], roi[3]),
                                  (255, 255, 0), 2)
                    cv2.putText(disp, "ROI", (roi[0], roi[1] - 5),
                                cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 0), 1)

                # Vẽ bounding box
                for det in detections:
                    x1, y1 = det["x1"], det["y1"]
                    x2, y2 = det["x2"], det["y2"]
                    label = det["label"]
                    conf = det["confidence"]
                    tid = det.get("tracker_id", -1)

                    color = (0, 255, 0) if label == "BSD" else (255, 0, 0)
                    cv2.rectangle(disp, (x1, y1), (x2, y2), color, 2)
                    text = f"{label} {conf:.2f} ID:{tid}"
                    cv2.putText(disp, text, (x1, y1 - 8),
                                cv2.FONT_HERSHEY_SIMPLEX, 0.6, color, 2)

                # FPS + OCR status
                elapsed = time.time() - fps_start
                fps = frame_count / elapsed if elapsed > 0 else 0
                ocr_pending = ocr_worker.pending if ocr_worker else 0
                ocr_avg = ocr_worker.avg_ms if ocr_worker else 0
                status_text = (f"FPS: {fps:.1f} | Plates: {total_plates}"
                               f" | OCR queue: {ocr_pending}"
                               f" | OCR avg: {ocr_avg:.0f}ms")
                cv2.putText(disp, status_text, (10, 30),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 255), 2)

                cv2.imshow("Gate System - License Plate", disp)
                key = cv2.waitKey(1)
                if key == ord("q") or key == 27:
                    break

            # Log FPS periodic
            if frame_count % 300 == 0:
                elapsed = time.time() - fps_start
                fps = frame_count / elapsed if elapsed > 0 else 0
                print(f"[INFO] Frame {frame_count} | FPS: {fps:.1f} | Plates: {total_plates}")

    except KeyboardInterrupt:
        print("\n[INFO] Dung boi Ctrl+C")
    finally:
        cam.stop()
        if ocr_worker:
            print("[INFO] Doi OCR worker xu ly not...")
            ocr_worker.stop()
        if not args.no_display:
            cv2.destroyAllWindows()
        elapsed = time.time() - fps_start
        fps = frame_count / elapsed if elapsed > 0 else 0
        ocr_count = ocr_worker.total_processed if ocr_worker else 0
        ocr_avg = ocr_worker.avg_ms if ocr_worker else 0
        print(f"[INFO] Done. Frames: {frame_count} | FPS: {fps:.1f} | Crops: {total_plates}")
        print(f"[INFO] OCR processed: {ocr_count} | Avg OCR: {ocr_avg:.0f}ms")
        print(f"[INFO] Ket qua: {os.path.abspath(output_dir)}/")
        print(f"[INFO] CSV log: {os.path.abspath(args.csv)}")


if __name__ == "__main__":
    main()
