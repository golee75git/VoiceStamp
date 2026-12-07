@echo off
setlocal
cd /d "%~dp0"
if not exist "src.pre-home-menu-scale\components\CameraScreen.tsx" (
  echo Backup not found
  exit /b 1
)
copy /Y "src.pre-home-menu-scale\components\CameraScreen.tsx" "src\components\CameraScreen.tsx" >nul
if exist "public.pre-home-menu-scale\help.html" copy /Y "public.pre-home-menu-scale\help.html" "public\help.html" >nul
echo Restored home menu scale.
endlocal
