@echo off
chcp 65001 >nul
cd /d "%~dp0"
copy /Y "src.pre-home-themes\components\*.tsx" "src\components\" >nul
copy /Y "src.pre-home-themes\services\*.ts" "src\services\" >nul
del /Q "src\components\HomeThemes.tsx" 2>nul
echo Restored: before home themes.
