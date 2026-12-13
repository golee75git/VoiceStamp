@echo off
chcp 65001 >nul
cd /d "%~dp0"
copy /Y "src.pre-voice-capture\components\CameraScreen.tsx" "src\components\CameraScreen.tsx" >nul
copy /Y "package.json.pre-voice-capture" "package.json" >nul
copy /Y "package-lock.json.pre-voice-capture" "package-lock.json" >nul
del /Q "src\components\VoiceCaptureOverlay.tsx" 2>nul
del /Q "src\hooks\useVoiceCaptureSession.ts" 2>nul
del /Q "src\services\voiceCommandParser.ts" 2>nul
del /Q "src\services\voiceSiteMatch.ts" 2>nul
del /Q "src\services\voiceCaptureSettings.ts" 2>nul
del /Q "scripts\test-voice-command.mjs" 2>nul
echo Restored: before voice capture mode.
