# AI Badge Integration Summary 🤖

## What Was Done

### 1. Database Schema Update

**Files:**

- `backend/src/models/ParkingSession.model.js` - Added `source` and `camera_id` fields
- `backend/migrations/001_add_source_camera_id.sql` - Migration script
- `backend/migrations/README.md` - Migration guide

**Changes:**

```javascript
source: {
  type: DataTypes.ENUM("manual", "ai_camera"),
  defaultValue: "manual"
}

camera_id: {
  type: DataTypes.STRING(50),
  allowNull: true
}
```

**Purpose:** Track whether a parking session was created manually by staff or automatically by AI camera

---

### 2. Backend Controllers Update

**Files:**

- `backend/src/controllers/aiWebhook.controller.js` - AI webhook saves source="ai_camera"
- `backend/src/controllers/parkingSession.controller.js` - Manual entry saves source="manual"

**Changes:**

```javascript
// AI Camera creates sessions with:
source: "ai_camera",
camera_id: camera_id || null

// Manual creates sessions with:
source: "manual",
camera_id: null
```

---

### 3. Frontend Components

**New Files:**

- `frontend/src/components/common/AIBadge.jsx` - Purple "AI" badge component

**Modified Files:**

- `frontend/src/components/parking/ParkingCard.jsx` - Shows AI badge next to license plate

**Features:**

- Purple gradient badge with camera icon
- Shows "AI" text
- Tooltip shows camera ID on hover
- Only appears for AI-detected vehicles (source="ai_camera")

---

### 4. Test Script Update

**File:** `test_backend.py`

**New Features:**

- Test health, stats, vehicle entry/exit endpoints
- Support for `--auto` flag to run full automated tests
- Tests multiple vehicle types (car, motorcycle, truck)
- Verifies source and camera_id are sent correctly

---

## How It Works

### Backend Flow

```
1. Jetson Nano detects vehicle
2. Sends POST to /api/ai/vehicle-entry with:
   - license_plate
   - vehicle_type
   - camera_id
   - timestamp
3. Backend saves session with source="ai_camera"
4. Emits WebSocket event to frontend
```

### Frontend Display

```
1. ParkingCard receives session data
2. Checks if session.source === "ai_camera"
3. If true, displays purple AI badge
4. Badge shows camera icon + "AI" text
5. Hover shows camera ID (e.g., "CAM_ENTRY_01")
```

---

## Visual Result

### Before:

```
┌─────────────────────────┐
│ 30A12345     [Đang gửi] │
│ Xe ô tô                 │
└─────────────────────────┘
```

### After (AI Detected):

```
┌─────────────────────────┐
│ 30A12345 [📷 AI] [Đang gửi] │
│ Xe ô tô                 │
└─────────────────────────┘
   ↑ Purple gradient badge
```

---

## Testing Instructions

### 1. Run Database Migration

```bash
# Using MySQL CLI
mysql -u root -p parking_db < backend/migrations/001_add_source_camera_id.sql

# Or read: backend/migrations/README.md for other methods
```

### 2. Start Backend

```bash
cd backend
npm run dev
```

### 3. Start Frontend

```bash
cd frontend
npm run dev
```

### 4. Run Test Script

```bash
# Run automatic tests
python test_backend.py --auto

# Or test specific plate
python test_backend.py --plate 30A12345 --type car
```

### 5. Check Frontend

- Open http://localhost:5173
- Login to admin panel
- Go to "Xe đang gửi" (Active Parking)
- You should see purple "AI" badges on vehicles created by test_backend.py
- Hover over the badge to see camera ID

---

## Integration with Jetson Nano

### Jetson Command:

```bash
python3 deepstream_crop.py \
  --backend http://192.168.1.100:5000 \
  --camera-id CAM_ENTRY_01
```

### Result:

- Jetson detects vehicle → Reads plate with OCR → POST to backend
- Backend saves with `source="ai_camera"` and `camera_id="CAM_ENTRY_01"`
- Frontend shows AI badge with camera icon
- Toast notification: "🚗 AI phát hiện xe mới: 30A12345 tại cổng vào"

---

## Files Summary

### Created/Modified:

```
backend/
  ├── src/
  │   ├── models/
  │   │   └── ParkingSession.model.js          [MODIFIED] +source, +camera_id
  │   ├── controllers/
  │   │   ├── aiWebhook.controller.js          [MODIFIED] +source="ai_camera"
  │   │   └── parkingSession.controller.js     [MODIFIED] +source="manual"
  │
  └── migrations/
      ├── 001_add_source_camera_id.sql         [NEW] Migration script
      └── README.md                             [NEW] Migration guide

frontend/
  └── src/
      └── components/
          ├── common/
          │   └── AIBadge.jsx                   [NEW] AI badge component
          └── parking/
              └── ParkingCard.jsx               [MODIFIED] +AIBadge integration

test_backend.py                                 [NEW/UPDATED] Test script with source/camera_id
```

---

## Benefits

✅ **Visual Distinction:** Staff can instantly see which vehicles were detected by AI vs manual entry

✅ **Audit Trail:** Database now tracks the source of each parking session

✅ **Camera Identification:** Know which camera detected each vehicle

✅ **Better UX:** Purple AI badge provides quick visual feedback

✅ **Testing:** Complete test coverage with test_backend.py

---

## Next Steps

1. ✅ Run database migration
2. ✅ Test with test_backend.py --auto
3. ✅ Verify AI badges appear in frontend
4. 🔲 Deploy to production
5. 🔲 Configure real Jetson Nano cameras
6. 🔲 Monitor AI detection accuracy

---

## Notes

- AI badges only appear when `source="ai_camera"`
- Manual entries (source="manual") show NO badge
- Camera ID appears in tooltip on hover
- Badge is purple gradient to distinguish from other badges (green/red/yellow status badges)
