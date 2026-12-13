@echo off
chcp 65001 >nul
cd /d "%~dp0"
copy /Y "src.pre-voice-sheet\components\*.tsx" "src\components\" >nul
copy /Y "src.pre-voice-sheet\services\*.ts" "src\services\" >nul
copy /Y "src.pre-voice-sheet\hooks\*.ts" "src\hooks\" >nul
del /Q "src\components\VoiceSaveSheetBar.tsx" 2>nul
echo Restored: before voice save sheet.
