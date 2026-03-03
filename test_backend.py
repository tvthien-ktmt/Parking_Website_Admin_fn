#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Test Backend AI Integration
File: test_backend.py
Purpose: Simulate Jetson Nano AI camera sending vehicle detection data to backend API
"""

import requests
import json
import time
import argparse
from datetime import datetime

# Backend API Configuration
BACKEND_URL = "http://localhost:5000"  # Change if your backend runs on different port
API_BASE = f"{BACKEND_URL}/api/ai"


class BackendTester:
    """Test backend AI integration endpoints"""
    
    def __init__(self, backend_url=BACKEND_URL):
        self.backend_url = backend_url
        self.api_base = f"{backend_url}/api/ai"
        
    def test_health(self):
        """Test health check endpoint"""
        print("\n🏥 Testing Health Check...")
        try:
            response = requests.get(f"{self.api_base}/health", timeout=5)
            print(f"   Status: {response.status_code}")
            print(f"   Response: {response.json()}")
            return response.status_code == 200
        except Exception as e:
            print(f"   ❌ Error: {e}")
            return False
    
    def test_stats(self):
        """Test statistics endpoint"""
        print("\n📊 Testing Stats Endpoint...")
        try:
            response = requests.get(f"{self.api_base}/stats", timeout=5)
            print(f"   Status: {response.status_code}")
            data = response.json()
            if data.get("success"):
                stats = data.get("data", {})
                print(f"   Total Sessions: {stats.get('total_sessions', 0)}")
                print(f"   Currently Parked: {stats.get('currently_parked', 0)}")
            else:
                print(f"   Response: {data}")
            return response.status_code == 200
        except Exception as e:
            print(f"   ❌ Error: {e}")
            return False
    
    def test_vehicle_entry(self, plate="30A12345", vehicle_type="car", camera_id="CAM_ENTRY_01"):
        """Test vehicle entry endpoint"""
        print(f"\n🚗 Testing Vehicle Entry: {plate}...")
        
        payload = {
            "license_plate": plate,
            "vehicle_type": vehicle_type,
            "camera_id": camera_id,
            "timestamp": datetime.now().isoformat(),
            "image_url": f"http://example.com/parking/{plate}.jpg"
        }
        
        try:
            response = requests.post(
                f"{self.api_base}/vehicle-entry",
                json=payload,
                timeout=5
            )
            print(f"   Status: {response.status_code}")
            data = response.json()
            print(f"   Response: {json.dumps(data, indent=2, ensure_ascii=False)}")
            
            if data.get("success"):
                session = data.get("data", {})
                print(f"   ✅ Session ID: {session.get('id')}")
                print(f"   ✅ Source: {session.get('source', 'N/A')}")
                print(f"   ✅ Camera: {session.get('camera_id', 'N/A')}")
                return session.get("id")
            else:
                print(f"   ⚠️ {data.get('message')}")
                return None
                
        except Exception as e:
            print(f"   ❌ Error: {e}")
            return None
    
    def test_vehicle_exit(self, plate="30A12345", camera_id="CAM_EXIT_01"):
        """Test vehicle exit endpoint"""
        print(f"\n🚪 Testing Vehicle Exit: {plate}...")
        
        payload = {
            "license_plate": plate,
            "camera_id": camera_id,
            "timestamp": datetime.now().isoformat()
        }
        
        try:
            response = requests.post(
                f"{self.api_base}/vehicle-exit",
                json=payload,
                timeout=5
            )
            print(f"   Status: {response.status_code}")
            data = response.json()
            print(f"   Response: {json.dumps(data, indent=2, ensure_ascii=False)}")
            
            if data.get("success"):
                result = data.get("data", {})
                print(f"   ✅ Amount: {result.get('amount', 0)} VND")
                print(f"   ✅ Duration: {result.get('duration', 'N/A')}")
            else:
                print(f"   ⚠️ {data.get('message')}")
                
            return response.status_code == 200
            
        except Exception as e:
            print(f"   ❌ Error: {e}")
            return False
    
    def test_full_cycle(self, plate="TEST001", vehicle_type="car"):
        """Test complete entry -> exit cycle"""
        print(f"\n🔄 Testing Full Cycle for {plate}...")
        
        # Entry
        session_id = self.test_vehicle_entry(plate, vehicle_type, "CAM_ENTRY_01")
        if not session_id:
            print("   ❌ Entry failed, stopping test")
            return False
        
        print(f"\n⏳ Waiting 3 seconds before exit...")
        time.sleep(3)
        
        # Exit
        success = self.test_vehicle_exit(plate, "CAM_EXIT_01")
        
        if success:
            print(f"\n✅ Full cycle completed for {plate}")
        else:
            print(f"\n❌ Exit failed for {plate}")
            
        return success


def main():
    parser = argparse.ArgumentParser(description="Test Backend AI Integration")
    parser.add_argument("--url", default=BACKEND_URL, help="Backend URL")
    parser.add_argument("--plate", default="30A12345", help="Test license plate")
    parser.add_argument("--type", default="car", help="Vehicle type")
    parser.add_argument("--auto", action="store_true", help="Run automatic full test")
    
    args = parser.parse_args()
    
    tester = BackendTester(args.url)
    
    if args.auto:
        print("="*60)
        print(" AUTOMATIC BACKEND AI INTEGRATION TEST")
        print("="*60)
        
        # Test 1: Health Check
        if not tester.test_health():
            print("\n❌ Backend not responding, stopping tests")
            return
        
        # Test 2: Stats
        tester.test_stats()
        
        # Test 3: Full cycle with different vehicles
        test_vehicles = [
            ("30A11111", "car", "CAM_ENTRY_01"),
            ("29B22222", "motorcycle", "CAM_ENTRY_01"),
            ("51C33333", "truck", "CAM_ENTRY_01"),
        ]
        
        for plate, vtype, camera in test_vehicles:
            tester.test_full_cycle(plate, vtype)
            time.sleep(2)
        
        # Final stats
        print("\n" + "="*60)
        tester.test_stats()
        print("="*60)
        print("\n✅ All tests completed!")
        
    else:
        # Manual test with specified plate
        tester.test_health()
        tester.test_stats()
        tester.test_full_cycle(args.plate, args.type)


if __name__ == "__main__":
    main()
