@echo off
chcp 65001 >nul
title Cloudflare Tunnel - SePay Webhook

echo ============================================================
echo  CLOUDFLARE TUNNEL - Tao URL public cho SePay Webhook
echo ============================================================
echo.
echo Backend dang chay tai: http://localhost:5000
echo URL webhook cua ban se la: https://xxxxx.trycloudflare.com/api/webhook/sepay
echo.
echo SAU KHI CHAY:
echo  1. Copy URL https://xxxxx.trycloudflare.com
echo  2. Vao SePay Dashboard ^> Webhooks
echo  3. Them moi Webhook:
echo     - URL: https://xxxxx.trycloudflare.com/api/webhook/sepay
echo     - Su kien: Co tien vao
echo     - Khieu chung thuc: Khong can chung thuc (hoac API Key)
echo  4. Bam Them de luu
echo.
echo ============================================================
echo Dang khoi dong tunnel...
echo ============================================================
echo.

cloudflared tunnel --url http://localhost:5000

pause
