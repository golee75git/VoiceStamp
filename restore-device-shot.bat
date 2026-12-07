@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Restoring the system-camera path from before the device camera bridge.
copy /Y "android.pre-device-shot\app\src\main\java\com\voicestamp\app\MainActivity.kt" "android\app\src\main\java\com\voicestamp\app\MainActivity.kt" >nul
copy /Y "android.pre-device-shot\app\src\main\java\com\voicestamp\app\MainApplication.kt" "android\app\src\main\java\com\voicestamp\app\MainApplication.kt" >nul
copy /Y "android.pre-device-shot\app\src\main\AndroidManifest.xml" "android\app\src\main\AndroidManifest.xml" >nul
copy /Y "src.pre-device-shot\services\pickStampImage.ts" "src\services\pickStampImage.ts" >nul
copy /Y "public.pre-device-shot\help.html" "public\help.html" >nul
if exist "android\app\src\main\java\com\voicestamp\app\DeviceShotBridge.kt" del /Q "android\app\src\main\java\com\voicestamp\app\DeviceShotBridge.kt"
if exist "android\app\src\main\res\xml\device_shot_paths.xml" del /Q "android\app\src\main\res\xml\device_shot_paths.xml"
echo Restored. Android system camera again uses the previous picker call. Rebuild the APK after restore.
