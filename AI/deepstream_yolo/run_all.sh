#!/bin/bash
# ==============================================================
# run_all.sh - Chạy cả DeepStream crop + PaddleOCR cùng lúc
# ==============================================================
# Sử dụng:
#   chmod +x run_all.sh
#   ./run_all.sh
#   ./run_all.sh --source rtsp://admin:pass@192.168.1.14:554/Streaming/Channels/102
#   ./run_all.sh --source /path/to/video.mp4 --no-display
# ==============================================================

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

# Tạo thư mục output
mkdir -p plates

echo "============================================================"
echo "  DeepStream License Plate Detection + PaddleOCR"
echo "============================================================"
echo ""

# Cleanup khi thoát
cleanup() {
    echo ""
    echo "[INFO] Stopping all processes..."
    if [ ! -z "$PID_DS" ]; then
        kill $PID_DS 2>/dev/null
        wait $PID_DS 2>/dev/null
    fi
    if [ ! -z "$PID_OCR" ]; then
        kill $PID_OCR 2>/dev/null
        wait $PID_OCR 2>/dev/null
    fi
    echo "[INFO] All stopped."
    echo "[INFO] Check results in: $SCRIPT_DIR/plates/"
    echo "[INFO] CSV log: $SCRIPT_DIR/plates_log.csv"
}
trap cleanup EXIT INT TERM

# ---- Terminal 1: OCR Service (start first so it's ready) ----
echo "[1/2] Starting OCR service..."
python3 ocr_service.py plates --csv plates_log.csv &
PID_OCR=$!
sleep 3  # Chờ PaddleOCR load model

# ---- Terminal 2: DeepStream crop ----
echo "[2/2] Starting DeepStream pipeline..."
python3 deepstream_crop_plates.py -c deepstream_app_config.txt "$@" &
PID_DS=$!

echo ""
echo "[INFO] Both services running."
echo "[INFO] Press Ctrl+C to stop."
echo ""

# Chờ DeepStream (process chính)
wait $PID_DS
