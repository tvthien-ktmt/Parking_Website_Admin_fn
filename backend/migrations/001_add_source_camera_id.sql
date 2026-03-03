-- Migration: Add source and camera_id columns to parking_sessions table
-- Purpose: Track whether a parking session was created manually or by AI camera
-- Date: 2024

-- Step 1: Add source column (enum: 'manual' or 'ai_camera')
ALTER TABLE parking_sessions 
ADD COLUMN source ENUM('manual', 'ai_camera') NOT NULL DEFAULT 'manual'
AFTER amount;

-- Step 2: Add camera_id column (nullable string for AI camera identification)
ALTER TABLE parking_sessions 
ADD COLUMN camera_id VARCHAR(50) NULL
AFTER source;

-- Step 3: Update existing records to have 'manual' source (already default, but explicit)
UPDATE parking_sessions 
SET source = 'manual' 
WHERE source IS NULL;

-- Step 4: Create index for better query performance on camera_id
CREATE INDEX idx_parking_sessions_camera_id ON parking_sessions(camera_id);

-- Step 5: Create index for source column
CREATE INDEX idx_parking_sessions_source ON parking_sessions(source);

-- Verification Query
-- SELECT id, license_plate, source, camera_id, status, time_in FROM parking_sessions LIMIT 10;
