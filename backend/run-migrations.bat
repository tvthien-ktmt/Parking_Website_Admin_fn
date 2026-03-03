@echo off
echo ============================================
echo   SETUP DATABASE - PARKING SYSTEM
echo ============================================
echo.
echo Dang chay migrations bang Node.js...
echo.

node run-migrations.js

if %errorlevel% neq 0 (
    echo.
    echo  Co loi xay ra!
    pause
    exit /b 1
)

echo.
echo ============================================
echo    HOAN TAT!
echo ============================================
pause

