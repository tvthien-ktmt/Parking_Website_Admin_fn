#!/usr/bin/env python3
"""
DeepStream Crop Biển Số
=======================
Dùng DeepStream pipeline (HW decode, nvinfer, NvDCF tracker) → crop biển số → lưu ảnh.
Realtime trên Jetson Orin, không delay.

Chạy:
    python3.10 deepstream_crop.py
    python3.10 deepstream_crop.py --source rtsp://admin:To%40200519@192.168.1.13:554/Streaming/Channels/102
    python3.10 deepstream_crop.py --no-display
    python3.10 deepstream_crop.py --ocr          # Thêm PaddleOCR đọc biển
"""

import sys
import os
import time
import argparse
import configparser
from datetime import datetime
from collections import deque
import threading

import gi
gi.require_version("Gst", "1.0")
from gi.repository import Gst, GLib

import pyds
import numpy as np
import cv2

# HTTP Request để gửi lên backend
try:
    import requests
    HAS_REQUESTS = True
except ImportError:
    HAS_REQUESTS = False
    print("[WARN] 'requests' not installed. Webhook disabled. Install: pip install requests")

# ==============================================================================
# Config
# ==============================================================================
LABELS = ["BSD", "BSV"]
OUTPUT_FOLDER = "plates"
MIN_CONFIDENCE = 0.3
MIN_BOX_W = 50
MIN_BOX_H = 20
BESTSHOT_BUFFER_SEC = 1.5
GLOBAL_PLATE_COOLDOWN = 300
MAX_CROPS_PER_TRACKER = 2

# Gate mode: chỉ lưu 1 ảnh best-shot khi biển rời frame
GATE_MAX_CROPS = 1
GATE_BESTSHOT_SEC = 0       # 0 = chỉ flush khi mất tracker
GATE_MISSING_FRAMES = 15    # Sau 15 frame không thấy → coi như đã đi

MUXER_BATCH_TIMEOUT_USEC = 40000
MUXER_OUTPUT_WIDTH = 1280
MUXER_OUTPUT_HEIGHT = 720

# ==============================================================================
# PaddleOCR (optional)
# ==============================================================================
try:
    from paddleocr import PaddleOCR
    HAS_PADDLE = True
except ImportError:
    HAS_PADDLE = False

# ==============================================================================
# Helpers
# ==============================================================================

def get_frame_from_buffer(gst_buffer, batch_meta, frame_meta):
    """Lấy numpy frame từ GstBuffer qua pyds (zero-copy trên Jetson)."""
    n_frame = pyds.get_nvds_buf_surface(hash(gst_buffer), frame_meta.batch_id)
    # n_frame là numpy array (HxWx4 RGBA)
    frame = np.array(n_frame, copy=True)
    frame = cv2.cvtColor(frame, cv2.COLOR_RGBA2BGR)
    return frame


class PlateOCRSimple:
    """PaddleOCR wrapper đơn giản."""
    def __init__(self, use_gpu=True):
        if not HAS_PADDLE:
            self.ocr = None
            return
        print("[OCR] Initializing PaddleOCR...")
        self.ocr = PaddleOCR(use_angle_cls=True, lang="en",
                              use_gpu=use_gpu, show_log=False)
        print("[OCR] Ready.")

    def read(self, img):
        if self.ocr is None:
            return "", 0
        try:
            result = self.ocr.ocr(img, cls=True)
        except Exception:
            return "", 0
        if not result or not result[0]:
            return "", 0
        texts, total_conf = [], 0
        for line in result[0]:
            texts.append(line[1][0])
            total_conf += line[1][1]
        raw = " ".join(texts)
        avg_conf = total_conf / len(result[0])
        return raw, avg_conf


# ==============================================================================
# ==============================================================================
# Webhook Helper - Gửi biển số lên Backend API
# ==============================================================================
def send_to_backend(plate_text, vehicle_type, camera_id, backend_url, confidence=0.0):
    """Gửi biển số đã đọc được lên Backend API"""
    if not HAS_REQUESTS or not backend_url:
        return False
    
    try:
        payload = {
            "license_plate": plate_text,
            "vehicle_type": vehicle_type or "car",
            "camera_id": camera_id or "CAM_01",
            "timestamp": datetime.utcnow().isoformat() + 'Z',
            "confidence": confidence
        }
        
        response = requests.post(
            backend_url,
            json=payload,
            headers={"Content-Type": "application/json"},
            timeout=3
        )
        
        if response.status_code in [200, 201]:
            result = response.json()
            if result.get('success'):
                print(f"  ✅ [BACKEND] Sent: {plate_text} -> {backend_url}")
                return True
            else:
                print(f"  ⚠️ [BACKEND] Error: {result.get('message')}")
                return False
        else:
            print(f"  ❌ [BACKEND] HTTP {response.status_code}")
            return False
            
    except Exception as e:
        print(f"  ❌ [BACKEND] Exception: {e}")
        return False


# ==============================================================================
# OSD Probe — nơi crop biển số
# ==============================================================================
def make_osd_probe(output_dir, min_conf, min_w, min_h,
                   bestshot_sec, cooldown_sec, max_per_tracker,
                   ocr_engine=None, no_display=False, gate_mode=False,
                   backend_url=None, camera_id=None):
    """Tạo probe function gắn vào OSD sink pad."""

    bestshot_buffer = {}   # tid → {crop, conf, label, t_start, last_seen_frame}
    plate_seen = {}
    tracker_saved = {}
    frame_count = [0]
    total_crops = [0]
    fps_start = [time.time()]
    missing_frames = {}    # tid → số frame liên tiếp không thấy

    def osd_sink_pad_buffer_probe(pad, info, u_data):
        gst_buffer = info.get_buffer()
        if not gst_buffer:
            return Gst.PadProbeReturn.OK

        batch_meta = pyds.gst_buffer_get_nvds_batch_meta(hash(gst_buffer))
        l_frame = batch_meta.frame_meta_list

        while l_frame is not None:
            try:
                frame_meta = pyds.NvDsFrameMeta.cast(l_frame.data)
            except StopIteration:
                break

            frame_count[0] += 1
            now = time.time()

            # Lấy frame (chỉ khi cần crop)
            frame = None
            need_frame = False

            l_obj = frame_meta.obj_meta_list
            detections = []

            while l_obj is not None:
                try:
                    obj_meta = pyds.NvDsObjectMeta.cast(l_obj.data)
                except StopIteration:
                    break

                conf = obj_meta.confidence
                class_id = obj_meta.class_id
                tracker_id = obj_meta.object_id

                rect = obj_meta.rect_params
                x1 = int(rect.left)
                y1 = int(rect.top)
                w = int(rect.width)
                h = int(rect.height)
                x2 = x1 + w
                y2 = y1 + h

                if conf >= min_conf and w >= min_w and h >= min_h:
                    label = LABELS[class_id] if class_id < len(LABELS) else f"cls{class_id}"
                    detections.append({
                        "x1": x1, "y1": y1, "x2": x2, "y2": y2,
                        "conf": conf, "class_id": class_id,
                        "label": label, "tid": tracker_id
                    })
                    need_frame = True

                try:
                    l_obj = l_obj.next
                except StopIteration:
                    break

            # Lấy frame nếu cần crop
            if need_frame and frame is None:
                try:
                    frame = get_frame_from_buffer(gst_buffer, batch_meta, frame_meta)
                except Exception as e:
                    print(f"[WARN] Cannot get frame: {e}")
                    frame = None

            # Best-shot buffer
            if frame is not None:
                for det in detections:
                    tid = det["tid"]
                    conf = det["conf"]
                    label = det["label"]

                    if tracker_saved.get(tid, 0) >= max_per_tracker:
                        continue

                    x1 = max(0, det["x1"])
                    y1 = max(0, det["y1"])
                    x2 = min(frame.shape[1], det["x2"])
                    y2 = min(frame.shape[0], det["y2"])

                    crop = frame[y1:y2, x1:x2]
                    if crop.size == 0:
                        continue

                    if tid not in bestshot_buffer:
                        bestshot_buffer[tid] = {
                            "crop": crop.copy(), "conf": conf,
                            "label": label, "t_start": now
                        }
                    elif conf > bestshot_buffer[tid]["conf"]:
                        bestshot_buffer[tid].update({
                            "crop": crop.copy(), "conf": conf,
                            "label": label
                        })

            # Flush buffer
            active_tids = {d["tid"] for d in detections}
            flush_ids = []

            if gate_mode:
                # Gate mode: chỉ flush khi tracker biến mất đủ lâu
                for tid in list(bestshot_buffer.keys()):
                    if tid in active_tids:
                        missing_frames[tid] = 0  # reset
                        
                        #  GỬI LÊN BACKEND API
                        if backend_url and ocr_conf >= 0.5:  # Chỉ gửi khi confidence >= 50%
                            # Check xem đã gửi biển này trong cooldown chưa
                            if text not in plate_seen or (now - plate_seen.get(text, 0)) > cooldown_sec:
                                # Map label -> vehicle_type
                                vehicle_type_map = {
                                    "BSD": "motorcycle",  # Biển số đôi = xe máy
                                    "BSV": "car"          # Biển số vàng = xe hơi
                                }
                                vehicle_type = vehicle_type_map.get(label, "car")
                                
                                if send_to_backend(text, vehicle_type, camera_id, backend_url, ocr_conf):
                                    plate_seen[text] = now
                    else:
                        missing_frames[tid] = missing_frames.get(tid, 0) + 1
                        if missing_frames[tid] >= GATE_MISSING_FRAMES:
                            flush_ids.append(tid)
            else:
                # Normal mode: flush theo thời gian + khi mất tracker
                for tid, buf in bestshot_buffer.items():
                    if now - buf["t_start"] >= bestshot_sec:
                        flush_ids.append(tid)
                for tid in list(bestshot_buffer.keys()):
                    if tid not in active_tids and tid not in flush_ids:
                        flush_ids.append(tid)

            for tid in flush_ids:
                buf = bestshot_buffer.pop(tid, None)
                missing_frames.pop(tid, None)
                if buf is None:
                    continue

                crop = buf["crop"]
                conf = buf["conf"]
                label = buf["label"]

                ts = datetime.now().strftime("%Y%m%d_%H%M%S")
                fname = f"plate_{ts}_id{tid}_{label}_{conf:.2f}.jpg"
                fpath = os.path.join(output_dir, fname)
                cv2.imwrite(fpath, crop)
                total_crops[0] += 1
                tracker_saved[tid] = tracker_saved.get(tid, 0) + 1

                # OCR (nếu có)
                if ocr_engine:
                    text, ocr_conf = ocr_engine.read(crop)
                    if text:
                        txt_path = os.path.splitext(fpath)[0] + ".txt"
                        with open(txt_path, "w") as f:
                            f.write(f"plate: {text}\n")
                            f.write(f"ocr_conf: {ocr_conf:.4f}\n")
                            f.write(f"det_conf: {conf:.4f}\n")
                            f.write(f"class: {label}\n")
                            f.write(f"tracker_id: {tid}\n")
                            f.write(f"timestamp: {datetime.now().isoformat()}\n")
                        print(f"  [OK] {text} ({ocr_conf:.0%}) {label} conf={conf:.2f}")
                    else:
                        print(f"  [CROP] {fname} (no OCR text)")
                else:
                    print(f"  [CROP] {fname}")

            # Dọn dẹp
            if frame_count[0] % 1000 == 0:
                dead = [t for t in tracker_saved
                        if t not in active_tids and t not in bestshot_buffer]
                for t in dead:
                    del tracker_saved[t]

            # FPS log
            if frame_count[0] % 300 == 0:
                elapsed = time.time() - fps_start[0]
                fps = frame_count[0] / elapsed if elapsed > 0 else 0
                print(f"[INFO] Frame {frame_count[0]} | FPS: {fps:.1f} | Crops: {total_crops[0]}")

            try:
                l_frame = l_frame.next
            except StopIteration:
                break

        return Gst.PadProbeReturn.OK

    return osd_sink_pad_buffer_probe


# ==============================================================================
# Build DeepStream Pipeline
# ==============================================================================
def build_pipeline(source_uri, config_infer, engine_path,
                   tracker_ll_lib, tracker_config,
                   output_dir, min_conf, min_w, min_h,
                   bestshot_sec, cooldown_sec, max_per_tracker,
                   ocr_engine=None, no_display=False, **kwargs):
    """Build GStreamer pipeline: source → decode → mux → nvinfer → tracker → osd → sink"""

    Gst.init(None)
    pipeline = Gst.Pipeline()
    if not pipeline:
        sys.exit("[ERROR] Cannot create pipeline")

    # ---- Source ----
    source = Gst.ElementFactory.make("uridecodebin", "uri-decode-bin")
    source.set_property("uri", source_uri)

    # ---- Streammux ----
    streammux = Gst.ElementFactory.make("nvstreammux", "stream-muxer")
    streammux.set_property("batch-size", 1)
    streammux.set_property("width", MUXER_OUTPUT_WIDTH)
    streammux.set_property("height", MUXER_OUTPUT_HEIGHT)
    streammux.set_property("batched-push-timeout", MUXER_BATCH_TIMEOUT_USEC)
    streammux.set_property("live-source", 1)

    # ---- nvinfer (YOLOv8) ----
    pgie = Gst.ElementFactory.make("nvinfer", "primary-inference")
    pgie.set_property("config-file-path", config_infer)
    if engine_path and os.path.exists(engine_path):
        pgie.set_property("model-engine-file", engine_path)

    # ---- Tracker ----
    tracker = Gst.ElementFactory.make("nvtracker", "tracker")
    tracker.set_property("tracker-width", 640)
    tracker.set_property("tracker-height", 480)
    tracker.set_property("ll-lib-file", tracker_ll_lib)
    tracker.set_property("ll-config-file", tracker_config)

    # ---- Video convert + RGBA caps + OSD ----
    nvvidconv = Gst.ElementFactory.make("nvvideoconvert", "convertor")
    # Capsfilter ép output RGBA để get_nvds_buf_surface() hoạt động
    capsfilter = Gst.ElementFactory.make("capsfilter", "caps-filter")
    caps = Gst.Caps.from_string("video/x-raw(memory:NVMM), format=RGBA")
    capsfilter.set_property("caps", caps)
    nvosd = Gst.ElementFactory.make("nvdsosd", "onscreendisplay")
    nvosd.set_property("process-mode", 1)  # GPU

    # ---- Sink ----
    if no_display:
        sink = Gst.ElementFactory.make("fakesink", "fakesink")
    else:
        # Thử nv3dsink (Jetson) → fallback nveglglessink → ximagesink
        sink = Gst.ElementFactory.make("nv3dsink", "nv3d-sink")
        if not sink:
            sink = Gst.ElementFactory.make("nveglglessink", "nvvideo-renderer")
        if not sink:
            # Cần thêm videoconvert cho ximagesink
            sink = Gst.ElementFactory.make("xvimagesink", "xv-sink")
    sink.set_property("sync", 0)  # Không sync → realtime

    # ---- Add to pipeline ----
    for el in [source, streammux, pgie, tracker, nvvidconv, capsfilter, nvosd, sink]:
        if not el:
            sys.exit(f"[ERROR] Cannot create element")
        pipeline.add(el)

    # ---- Link ----
    # streammux → pgie → tracker → nvvidconv → nvosd → sink
    streammux.link(pgie)
    pgie.link(tracker)
    tracker.link(nvvidconv)
    nvvidconv.link(capsfilter)
    capsfilter.link(nvosd)
    nvosd.link(sink)

    # ---- uridecodebin pad-added callback ----
    def decodebin_newpad(decodebin, pad):
        caps = pad.get_current_caps()
        if not caps:
            return
        struct = caps.get_structure(0)
        name = struct.get_name()
        if name.startswith("video/"):
            sinkpad = streammux.request_pad_simple("sink_0")
            if sinkpad and not sinkpad.is_linked():
                pad.link(sinkpad)
                print(f"[PIPELINE] Video pad linked: {name}")

    source.connect("pad-added", decodebin_newpad)

    # ---- Probe trên OSD sink pad ----
    osdsinkpad = nvosd.get_static_pad("sink")
    probe_fn = make_osd_probe(
        output_dir, min_conf, min_w, min_h,
        bestshot_sec, cooldown_sec, max_per_tracker,
        ocr_engine=ocr_engine, no_display=no_display,
        gate_mode=kwargs.get("gate_mode", False),
        backend_url=backend_url,
        camera_id=camera_id
    )
    osdsinkpad.add_probe(Gst.PadProbeType.BUFFER, probe_fn, 0)

    return pipeline


# ==============================================================================
# Main
# ==============================================================================
def parse_app_config(config_path):
    if not os.path.exists(config_path):
        return {}
    cfg = configparser.RawConfigParser()
    cfg.read(config_path)
    s = {}
    if cfg.has_section("source0"):
        s["uri"] = cfg.get("source0", "uri", fallback="")
    if cfg.has_section("primary-gie"):
        s["config_infer"] = cfg.get("primary-gie", "config-file", fallback="")
        s["engine"] = cfg.get("primary-gie", "model-engine-file", fallback="")
    if cfg.has_section("tracker"):
        s["tracker_lib"] = cfg.get("tracker", "ll-lib-file", fallback="")
        s["tracker_config"] = cfg.get("tracker", "ll-config-file", fallback="")
    if cfg.has_section("img-save"):
        s["output_folder"] = cfg.get("img-save", "output-folder-path", fallback="plates")
        s["min_conf"] = cfg.getfloat("img-save", "min-confidence", fallback=0.3)
        s["min_w"] = cfg.getint("img-save", "min-box-width", fallback=50)
        s["min_h"] = cfg.getint("img-save", "min-box-height", fallback=20)
    return s


def main():
    parser = argparse.ArgumentParser(description="DeepStream Crop Biển Số")
    parser.add_argument("-c", "--config", default="deepstream_app_config.txt")
    parser.add_argument("--source", default=None, help="RTSP URI (override config)")
    parser.add_argument("--no-display", action="store_true")
    parser.add_argument("--ocr", action="store_true", help="Thêm PaddleOCR đọc biển")
    parser.add_argument("--cpu-ocr", action="store_true", help="OCR trên CPU")
    parser.add_argument("--gate-mode", action="store_true", help="Gate mode (buffer ngắn)")
    args = parser.parse_args()

    script_dir = os.path.dirname(os.path.abspath(__file__))
    os.chdir(script_dir)

    cfg = parse_app_config(args.config)

    source = args.source or cfg.get("uri", "")
    if not source:
        sys.exit("[ERROR] Không có source! Dùng --source rtsp://...")

    config_infer = cfg.get("config_infer", "config_infer_primary_yoloV8.txt")
    engine_path = cfg.get("engine", "best.engine")
    tracker_lib = cfg.get("tracker_lib",
        "/opt/nvidia/deepstream/deepstream-7.1/lib/libnvds_nvmultiobjecttracker.so")
    tracker_config = cfg.get("tracker_config",
        "/opt/nvidia/deepstream/deepstream-7.1/samples/configs/deepstream-app/config_tracker_NvDCF_perf.yml")
    output_dir = cfg.get("output_folder", OUTPUT_FOLDER)
    min_conf = cfg.get("min_conf", MIN_CONFIDENCE)
    min_w = cfg.get("min_w", MIN_BOX_W)
    min_h = cfg.get("min_h", MIN_BOX_H)

    if args.gate_mode:
        bestshot_sec = GATE_BESTSHOT_SEC
        cooldown_sec = 60
        max_per_tracker = GATE_MAX_CROPS
    else:
        bestshot_sec = BESTSHOT_BUFFER_SEC
        cooldown_sec = GLOBAL_PLATE_COOLDOWN
        max_per_tracker = MAX_CROPS_PER_TRACKER

    os.makedirs(output_dir, exist_ok=True)

    # Resolve paths
    if not os.path.isabs(config_infer):
        config_infer = os.path.join(script_dir, config_infer)
    if not os.path.isabs(engine_path):
        engine_path = os.path.join(script_dir, engine_path)

    print("=" * 60)
    print("  DeepStream Crop Biển Số (HW Decode + NvDCF Tracker)")
    print("=" * 60)
    print(f"  Source     : {source}")
    print(f"  Engine     : {engine_path}")
    print(f"  Infer cfg  : {config_infer}")
    print(f"  Output     : {output_dir}")
    print(f"  Min conf   : {min_conf}")
    print(f"  Gate mode  : {'ON' if args.gate_mode else 'OFF'}")
    print(f"  Buffer     : {bestshot_sec}s")
    print(f"  OCR        : {'ON' if args.ocr else 'OFF'}")
    print(f"  Display    : {'OFF' if args.no_display else 'ON'}")
    print(f"  Backend    : {args.backend or 'OFF'}")
    print(f"  Camera ID  : {args.camera_id}")
    print("=" * 60)

    # OCR
    ocr_engine = None
    if args.ocr and HAS_PADDLE:
        ocr_engine = PlateOCRSimple(use_gpu=not args.cpu_ocr)
    elif args.ocr:
        print("[WARN] PaddleOCR not installed, OCR disabled")

    # Build pipeline
    pipeline = build_pipeline(
        source_uri=source,
        config_infer=config_infer,
        engine_path=engine_path,
        tracker_ll_lib=tracker_lib,
        tracker_config=tracker_config,
        output_dir=output_dir,
        min_conf=min_conf,
        min_w=min_w,
        min_h=min_h,
        bestshot_sec=bestshot_sec,
        cooldown_sec=cooldown_sec,
        max_per_tracker=max_per_tracker,
        ocr_engine=ocr_engine,
        no_display=args.no_display,
        gate_mode=args.gate_mode,
        backend_url=args.backend,
        camera_id=args.camera_id
    )

    # Run
    print("[INFO] Starting pipeline...")
    pipeline.set_state(Gst.State.PLAYING)

    loop = GLib.MainLoop()

    bus = pipeline.get_bus()
    bus.add_signal_watch()

    def bus_call(bus, message, loop):
        t = message.type
        if t == Gst.MessageType.EOS:
            print("[INFO] End of stream")
            loop.quit()
        elif t == Gst.MessageType.ERROR:
            err, debug = message.parse_error()
            print(f"[ERROR] {err}: {debug}")
            loop.quit()
        elif t == Gst.MessageType.WARNING:
            err, debug = message.parse_warning()
            print(f"[WARN] {err}: {debug}")
        return True

    bus.connect("message", bus_call, loop)

    print("[INFO] Running... Ctrl+C to stop")
    try:
        loop.run()
    except KeyboardInterrupt:
        print("\n[INFO] Stopped by Ctrl+C")

    pipeline.set_state(Gst.State.NULL)
    print(f"[INFO] Output: {os.path.abspath(output_dir)}/")


if __name__ == "__main__":
    main()
