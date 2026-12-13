@echo off
chcp 65001 >nul
cd /d "%~dp0"
copy /Y "src.pre-voice-phrases\components\*.tsx" "src\components\" >nul
copy /Y "src.pre-voice-phrases\services\*.ts" "src\services\" >nul
echo Restored: before extra voice phrases.
