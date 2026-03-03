#!/usr/bin/env python3
"""
Test Script - Giả lập Jetson gửi biển số lên Backend
====================================================
Dùng để test API backend mà không cần Jetson thật.
"""

import sys
import time
import requests
from datetime import datetime

# Cấu hình
BACKEND_URL = "http://localhost:5000/api/ai/vehicle-entry"  # Thay đổi theo backend
CAMERA_ID = "CAM_TEST_01"

def test_vehicle_entry(license_plate, vehicle_type="car"):
    """Test gửi xe vào"""
    print(f"\n{'='*60}")
    print(f" TEST XE VÀO: {license_plate}")
    print(f"{'='*60}")
    
    payload = {
        "license_plate": license_plate,
        "vehicle_type": vehicle_type,
        "camera_id": CAMERA_ID,
        "timestamp": datetime.utcnow().isoformat() + 'Z',
        "confidence": 0.92
    }
    
    print(f"📤 Gửi POST request...")
    print(f"   URL: {BACKEND_URL}")
    print(f"   Data: {payload}")
    
    try:
        response = requests.post(
            BACKEND_URL,
            json=payload,
            headers={"Content-Type": "application/json"},
            timeout=5
        )
        
        print(f"\n Response:")
        print(f"   Status: {response.status_code}")
        print(f"   Body: {response.json()}")
        
        if response.status_code in [200, 201]:
            result = response.json()
            if result.get('success'):
                print(f"\n THÀNH CÔNG! Session ID: {result['data']['id']}")
                return result['data']
            else:
                print(f"\n LỖI: {result.get('message')}")
                return None
        else:
            print(f"\n HTTP Error: {response.status_code}")
            return None
            
    except Exception as e:
        print(f"\n Exception: {e}")
        return None


def test_vehicle_exit(license_plate):
    """Test xe ra"""
    print(f"\n{'='*60}")
    print(f"🚗 TEST XE RA: {license_plate}")
    print(f"{'='*60}")
    
    url = BACKEND_URL.replace("vehicle-entry", "vehicle-exit")
    
    payload = {
        "license_plate": license_plate,
        "camera_id": CAMERA_ID,
        "timestamp": datetime.utcnow().isoformat() + 'Z'
    }
    
    print(f"📤 Gửi POST request...")
    print(f"   URL: {url}")
    print(f"   Data: {payload}")
    
    try:
        response = requests.post(
            url,
            json=payload,
            headers={"Content-Type": "application/json"},
            timeout=5
        )
        
        print(f"\n📥 Response:")
        print(f"   Status: {response.status_code}")
        print(f"   Body: {response.json()}")
        
        if response.status_code == 200:
            result = response.json()
            if result.get('success'):
                data = result['data']
                print(f"\n✅ THÀNH CÔNG!")
                print(f"   Thời gian gửi: {data.get('parking_duration')}h")
                print(f"   Phí: {data.get('parking_fee')}đ")
                return result['data']
            else:
                print(f"\n❌ LỖI: {result.get('message')}")
                return None
        else:
            print(f"\n❌ HTTP Error: {response.status_code}")
            return None
            
    except Exception as e:
        print(f"\n❌ Exception: {e}")
        return None


def test_health():
    """Test kết nối backend"""
    url = BACKEND_URL.replace("/api/ai/vehicle-entry", "/api/ai/health")
    print(f"\n{'='*60}")
    print(f"🏥 TEST HEALTH CHECK")
    print(f"{'='*60}")
    print(f"📤 GET {url}")
    
    try:
        response = requests.get(url, timeout=3)
        print(f"\n📥 Response:")
        print(f"   Status: {response.status_code}")
        print(f"   Body: {response.json()}")
        
        if response.status_code == 200:
            print(f"\n✅ Backend đang chạy!")
            return True
        else:
            print(f"\n❌ Backend có vấn đề!")
            return False
            
    except Exception as e:
        print(f"\n❌ Không kết nối được backend: {e}")
        print(f"\n💡 Gợi ý:")
        print(f"   1. Backend có đang chạy không? (npm run dev)")
        print(f"   2. URL đúng chưa? Hiện tại: {BACKEND_URL}")
        print(f"   3. Firewall có chặn không?")
        return False


def run_full_test():
    """Chạy test đầy đủ: health check → xe vào → đợi → xe ra"""
    print(f"\n")
    print(f"╔{'═'*58}╗")
    print(f"║{' '*15}TEST FULL FLOW - PARKING SYSTEM{' '*12}║")
    print(f"╚{'═'*58}╝")
    
    # 1. Health check
    if not test_health():
        print(f"\n❌ Backend không sẵn sàng. Dừng test.")
        return
    
    time.sleep(1)
    
    # 2. Test xe vào
    test_plates = [
        ("30A12345", "car"),
        ("51G98765", "motorcycle"),
        ("29B11111", "car")
    ]
    
    for plate, vtype in test_plates:
        session = test_vehicle_entry(plate, vtype)
        if session:
            print(f"\n⏳ Đợi 2 giây trước khi test xe ra...")
            time.sleep(2)
            
            # 3. Test xe ra
            test_vehicle_exit(plate)
            
            print(f"\n" + "─"*60)
            time.sleep(1)
    
    print(f"\n{'='*60}")
    print(f"✅ HOÀN TẤT TEST!")
    print(f"{'='*60}")
    print(f"\n💡 Mở Web Admin để xem kết quả:")
    print(f"   http://localhost:3000")
    print(f"\n")


def interactive_mode():
    """Chế độ tương tác"""
    print(f"\n")
    print(f"╔{'═'*58}╗")
    print(f"║{' '*10}TEST INTERACTIVE - PARKING SYSTEM{' '*15}║")
    print(f"╚{'═'*58}╝")
    
    while True:
        print(f"\n{'─'*60}")
        print(f"Chọn hành động:")
        print(f"  1. Health check")
        print(f"  2. Test xe vào")
        print(f"  3. Test xe ra")
        print(f"  4. Test full flow (auto)")
        print(f"  5. Thoát")
        print(f"{'─'*60}")
        
        choice = input("Nhập lựa chọn (1-5): ").strip()
        
        if choice == "1":
            test_health()
        elif choice == "2":
            plate = input("Nhập biển số xe (vd: 30A12345): ").strip()
            vtype = input("Loại xe (car/motorcycle/truck) [car]: ").strip() or "car"
            test_vehicle_entry(plate, vtype)
        elif choice == "3":
            plate = input("Nhập biển số xe: ").strip()
            test_vehicle_exit(plate)
        elif choice == "4":
            run_full_test()
        elif choice == "5":
            print("\n👋 Tạm biệt!")
            break
        else:
            print("❌ Lựa chọn không hợp lệ!")


def main():
    if len(sys.argv) > 1:
        if sys.argv[1] == "--health":
            test_health()
        elif sys.argv[1] == "--entry":
            plate = sys.argv[2] if len(sys.argv) > 2 else "30A12345"
            vtype = sys.argv[3] if len(sys.argv) > 3 else "car"
            test_vehicle_entry(plate, vtype)
        elif sys.argv[1] == "--exit":
            plate = sys.argv[2] if len(sys.argv) > 2 else "30A12345"
            test_vehicle_exit(plate)
        elif sys.argv[1] == "--auto":
            run_full_test()
        elif sys.argv[1] == "--help":
            print(f"""
╔{'═'*58}╗
║{' '*10}TEST SCRIPT - PARKING SYSTEM BACKEND{' '*12}║
╚{'═'*58}╝

Cách dùng:
  python3 test_backend.py                # Chế độ tương tác
  python3 test_backend.py --health       # Test kết nối
  python3 test_backend.py --entry 30A12345 car      # Test xe vào
  python3 test_backend.py --exit 30A12345           # Test xe ra
  python3 test_backend.py --auto         # Test toàn bộ flow

Cấu hình trong code:
  BACKEND_URL = "{BACKEND_URL}"
  CAMERA_ID = "{CAMERA_ID}"
            """)
        else:
            print(f"❌ Tham số không hợp lệ. Dùng --help để xem hướng dẫn.")
    else:
        interactive_mode()


if __name__ == "__main__":
    main()
