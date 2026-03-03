"""
Jetson Nano Client - Parking System Integration
Gửi dữ liệu nhận diện biển số từ AI đến Backend API
"""

import requests
import json
from datetime import datetime
import base64
import time

class ParkingSystemClient:
    """
    Client để giao tiếp với Backend Parking System
    """
    
    def __init__(self, backend_url, camera_id, api_key=None):
        """
        Args:
            backend_url: URL của backend API (ví dụ: http://192.168.1.100:5000)
            camera_id: ID của camera (ví dụ: CAM_ENTRY_01, CAM_EXIT_01)
            api_key: API key để authenticate (optional)
        """
        self.backend_url = backend_url.rstrip('/')
        self.camera_id = camera_id
        self.api_key = api_key
        self.headers = {
            'Content-Type': 'application/json',
        }
        if api_key:
            self.headers['X-API-Key'] = api_key
    
    def test_connection(self):
        """
        Kiểm tra kết nối với backend
        """
        try:
            url = f"{self.backend_url}/api/ai/health"
            response = requests.get(url, headers=self.headers, timeout=5)
            
            if response.status_code == 200:
                print(f"✅ Kết nối backend thành công: {self.backend_url}")
                return True
            else:
                print(f"❌ Backend trả về status: {response.status_code}")
                return False
                
        except requests.exceptions.RequestException as e:
            print(f"❌ Lỗi kết nối backend: {e}")
            return False
    
    def send_vehicle_entry(self, license_plate, vehicle_type='car', image_path=None):
        """
        Gửi thông tin xe VÀO bãi
        
        Args:
            license_plate: Biển số xe (ví dụ: "30A12345")
            vehicle_type: Loại xe (car, motorcycle, truck, bus, other)
            image_path: Đường dẫn ảnh bằng chứng (optional)
        
        Returns:
            dict: Response từ backend
        """
        try:
            url = f"{self.backend_url}/api/ai/vehicle-entry"
            
            data = {
                "license_plate": license_plate.upper().strip(),
                "vehicle_type": vehicle_type,
                "camera_id": self.camera_id,
                "timestamp": datetime.utcnow().isoformat() + 'Z'
            }
            
            # Thêm ảnh nếu có
            if image_path:
                try:
                    with open(image_path, 'rb') as img_file:
                        image_data = base64.b64encode(img_file.read()).decode('utf-8')
                        data['image_base64'] = image_data
                except Exception as e:
                    print(f"⚠️ Không thể đọc ảnh: {e}")
            
            # Gửi request
            response = requests.post(url, json=data, headers=self.headers, timeout=10)
            result = response.json()
            
            if response.status_code == 201 and result.get('success'):
                session = result.get('data', {})
                print(f"🚗 ➡️  Xe VÀO: {license_plate} | ID: {session.get('id')}")
                return {
                    'success': True,
                    'session_id': session.get('id'),
                    'data': result
                }
            else:
                print(f"❌ Lỗi: {result.get('message')}")
                return {
                    'success': False,
                    'error': result.get('message')
                }
                
        except requests.exceptions.RequestException as e:
            print(f"❌ Lỗi kết nối: {e}")
            return {
                'success': False,
                'error': str(e)
            }
    
    def send_vehicle_exit(self, license_plate, image_path=None):
        """
        Gửi thông tin xe RA khỏi bãi
        
        Args:
            license_plate: Biển số xe
            image_path: Đường dẫn ảnh bằng chứng (optional)
        
        Returns:
            dict: Response từ backend (bao gồm phí đỗ xe)
        """
        try:
            url = f"{self.backend_url}/api/ai/vehicle-exit"
            
            data = {
                "license_plate": license_plate.upper().strip(),
                "camera_id": self.camera_id,
                "timestamp": datetime.utcnow().isoformat() + 'Z'
            }
            
            # Thêm ảnh nếu có
            if image_path:
                try:
                    with open(image_path, 'rb') as img_file:
                        image_data = base64.b64encode(img_file.read()).decode('utf-8')
                        data['image_base64'] = image_data
                except Exception as e:
                    print(f"⚠️ Không thể đọc ảnh: {e}")
            
            # Gửi request
            response = requests.post(url, json=data, headers=self.headers, timeout=10)
            result = response.json()
            
            if response.status_code == 200 and result.get('success'):
                data = result.get('data', {})
                fee = data.get('parking_fee', 0)
                duration = data.get('parking_duration', 0)
                print(f"🚗 ⬅️  Xe RA: {license_plate} | Phí: {fee}đ | Thời gian: {duration}h")
                return {
                    'success': True,
                    'parking_fee': fee,
                    'duration': duration,
                    'data': result
                }
            else:
                print(f"❌ Lỗi: {result.get('message')}")
                return {
                    'success': False,
                    'error': result.get('message')
                }
                
        except requests.exceptions.RequestException as e:
            print(f"❌ Lỗi kết nối: {e}")
            return {
                'success': False,
                'error': str(e)
            }
    
    def get_current_vehicles(self):
        """
        Lấy danh sách xe đang gửi trong bãi
        """
        try:
            url = f"{self.backend_url}/api/ai/stats"
            response = requests.get(url, headers=self.headers, timeout=5)
            
            if response.status_code == 200:
                result = response.json()
                stats = result.get('data', {})
                print(f"📊 Xe trong bãi: {stats.get('total_in_parking', 0)}")
                return result
            else:
                return None
                
        except requests.exceptions.RequestException as e:
            print(f"❌ Lỗi: {e}")
            return None


# ============================================
# MAIN - Ví dụ sử dụng
# ============================================

def main():
    """
    Hàm main - ví dụ sử dụng client
    """
    
    # Cấu hình
    BACKEND_URL = "http://192.168.1.100:5000"  # Thay đổi theo IP backend
    CAMERA_ID = "CAM_ENTRY_01"  # ID camera
    API_KEY = None  # Thêm API key nếu backend yêu cầu
    
    # Khởi tạo client
    client = ParkingSystemClient(BACKEND_URL, CAMERA_ID, API_KEY)
    
    # Test kết nối
    print("=" * 50)
    print("JETSON NANO - PARKING SYSTEM CLIENT")
    print("=" * 50)
    
    if not client.test_connection():
        print("❌ Không thể kết nối backend. Thoát!")
        return
    
    print("\n")
    
    # Ví dụ: Xe vào
    print("--- TEST: Xe vào ---")
    result1 = client.send_vehicle_entry(
        license_plate="30A12345",
        vehicle_type="car",
        image_path=None  # Thêm đường dẫn ảnh nếu có
    )
    print(f"Kết quả: {result1}\n")
    
    # Đợi 5 giây để giả lập xe đỗ
    print("⏳ Đợi 5 giây...")
    time.sleep(5)
    
    # Ví dụ: Xe ra
    print("\n--- TEST: Xe ra ---")
    result2 = client.send_vehicle_exit(
        license_plate="30A12345",
        image_path=None
    )
    print(f"Kết quả: {result2}\n")
    
    # Lấy thống kê
    print("\n--- Thống kê ---")
    client.get_current_vehicles()
    
    print("\n✅ Hoàn thành test!")


if __name__ == "__main__":
    main()
