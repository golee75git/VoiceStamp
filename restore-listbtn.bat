@echo off
chcp 65001 >nul
cd /d "%~dp0"
copy /Y "src.pre-listbtn\components\*.tsx" "src\components\" >nul
copy /Y "src.pre-listbtn\services\*.ts" "src\services\" >nul
del /Q "src\components\SkinListButtons.tsx" 2>nul
echo Restored: before skin list buttons.
