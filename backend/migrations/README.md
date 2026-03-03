# Database Migration Guide

## Migration: Add Source & Camera ID Tracking

### Overview

This migration adds two new columns to the `parking_sessions` table:

- `source`: Tracks whether a session was created manually or by AI camera
- `camera_id`: Stores the ID of the AI camera that detected the vehicle

### Prerequisites

- MySQL/MariaDB database running
- Access to MySQL client or phpMyAdmin
- Backend should be stopped during migration

---

## Option 1: Using MySQL Command Line

```bash
# Connect to MySQL
mysql -u root -p

# Select database
USE parking_db;  # Replace with your database name

# Run migration
SOURCE backend/migrations/001_add_source_camera_id.sql;

# Verify
SELECT id, license_plate, source, camera_id, status, time_in
FROM parking_sessions
LIMIT 10;
```

---

## Option 2: Manual SQL Commands

Copy and paste these commands into your MySQL client:

```sql
-- Add source column
ALTER TABLE parking_sessions
ADD COLUMN source ENUM('manual', 'ai_camera') NOT NULL DEFAULT 'manual'
AFTER amount;

-- Add camera_id column
ALTER TABLE parking_sessions
ADD COLUMN camera_id VARCHAR(50) NULL
AFTER source;

-- Update existing records
UPDATE parking_sessions
SET source = 'manual'
WHERE source IS NULL;

-- Create indexes
CREATE INDEX idx_parking_sessions_camera_id ON parking_sessions(camera_id);
CREATE INDEX idx_parking_sessions_source ON parking_sessions(source);
```

---

## Option 3: Using phpMyAdmin

1. Open phpMyAdmin
2. Select `parking_db` database
3. Click on `parking_sessions` table
4. Go to "SQL" tab
5. Paste the SQL commands from Option 2
6. Click "Go"

---

## Verification

After running the migration, verify with:

```sql
-- Check table structure
DESCRIBE parking_sessions;

-- You should see:
-- +---------------+------------------------------------------------+------+-----+---------+
-- | Field         | Type                                           | Null | Key | Default |
-- +---------------+------------------------------------------------+------+-----+---------+
-- | ...           | ...                                            | ...  | ... | ...     |
-- | source        | enum('manual','ai_camera')                     | NO   | MUL | manual  |
-- | camera_id     | varchar(50)                                    | YES  | MUL | NULL    |
-- +---------------+------------------------------------------------+------+-----+---------+

-- Test query
SELECT source, camera_id, COUNT(*) as count
FROM parking_sessions
GROUP BY source, camera_id;
```

---

## Rollback (if needed)

```sql
-- Remove indexes
DROP INDEX idx_parking_sessions_camera_id ON parking_sessions;
DROP INDEX idx_parking_sessions_source ON parking_sessions;

-- Remove columns
ALTER TABLE parking_sessions DROP COLUMN camera_id;
ALTER TABLE parking_sessions DROP COLUMN source;
```

---

## Auto-Migration with Sequelize (Alternative)

If you prefer automatic migration:

1. Make sure `sync: false` is set in `database.js`:

   ```javascript
   sequelize.sync({ force: false, alter: true });
   ```

2. Start backend:

   ```bash
   cd backend
   npm run dev
   ```

3. Sequelize will automatically alter the table to match the model

**⚠️ Warning:** `alter: true` can be destructive in production. Always backup first!

---

## Testing After Migration

Run the test script:

```bash
# Test backend API with new source/camera_id fields
python test_backend.py --auto

# Check if AI badges appear in frontend
# 1. Start backend: cd backend && npm run dev
# 2. Start frontend: cd frontend && npm run dev
# 3. Open http://localhost:5173
# 4. Run test script to create AI sessions
# 5. Look for purple "AI" badges next to license plates
```

---

## Troubleshooting

### Error: "Duplicate column name 'source'"

- The column already exists. Skip the ALTER TABLE command or use DROP COLUMN first.

### Error: "Table 'parking_sessions' doesn't exist"

- Check your database name
- Run `SHOW TABLES;` to see available tables
- Run the initial database setup first

### Source field always shows 'manual'

- Check aiWebhook.controller.js has `source: "ai_camera"` in the create() call
- Verify parkingSession.controller.js has `source: "manual"` for manual entries

---

## Next Steps

After successful migration:

1. ✅ Source and camera_id tracking enabled
2. ✅ AI badges will appear in frontend for AI-detected vehicles
3. ✅ Run `test_backend.py --auto` to verify the integration
4. ✅ Deploy to Jetson Nano and test with real cameras
