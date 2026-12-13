@echo off
chcp 65001 >nul
cd /d "%~dp0"
copy /Y "src.pre-voice-note\components\*.tsx" "src\components\" >nul
copy /Y "src.pre-voice-note\services\*.ts" "src\services\" >nul
echo Restored: before voice note and last photo view.
