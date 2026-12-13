@echo off
chcp 65001 >nul
cd /d "%~dp0"
copy /Y "src.pre-skin\components\*.tsx" "src\components\" >nul
copy /Y "src.pre-skin\services\*.ts" "src\services\" >nul
copy /Y "src.pre-skin\screens\*.tsx" "src\screens\" >nul
del /Q "src\services\skin.ts" 2>nul
echo Restored: before sub screen skins.
