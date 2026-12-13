@echo off
chcp 65001 >nul
cd /d "%~dp0"
copy /Y "src.pre-home-themes2\components\*.tsx" "src\components\" >nul
copy /Y "src.pre-home-themes2\services\*.ts" "src\services\" >nul
echo Restored: before C and E home themes.
