@echo off
setlocal
cd /d "%~dp0"
if not exist "src.pre-home-nav-captions\components\CameraScreen.tsx" (
  echo Backup not found
  exit /b 1
)
copy /Y "src.pre-home-nav-captions\components\CameraScreen.tsx" "src\components\CameraScreen.tsx" >nul
if exist "public.pre-home-nav-captions\help.html" copy /Y "public.pre-home-nav-captions\help.html" "public\help.html" >nul
echo Restored home nav captions.
endlocal
