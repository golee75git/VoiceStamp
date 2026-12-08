@echo off
setlocal
cd /d "%~dp0"
if exist "src.pre-save-sheet-leave\components\StampSaveModal.tsx" copy /Y "src.pre-save-sheet-leave\components\StampSaveModal.tsx" "src\components\StampSaveModal.tsx" >nul
if exist "src.pre-save-sheet-leave\screens\MainScreen.tsx" copy /Y "src.pre-save-sheet-leave\screens\MainScreen.tsx" "src\screens\MainScreen.tsx" >nul
if exist "src.pre-save-sheet-leave\apkBuildLabel.ts" copy /Y "src.pre-save-sheet-leave\apkBuildLabel.ts" "src\constants\apkBuildLabel.ts" >nul
if exist "src.pre-save-sheet-leave\utils\confirmAlert.ts" copy /Y "src.pre-save-sheet-leave\utils\confirmAlert.ts" "src\utils\confirmAlert.ts" >nul
if exist "public.pre-save-sheet-leave\help.html" copy /Y "public.pre-save-sheet-leave\help.html" "public\help.html" >nul
if exist "public.pre-save-sheet-leave\landing.html" copy /Y "public.pre-save-sheet-leave\landing.html" "public\landing.html" >nul
if exist "public.pre-save-sheet-leave\info.html" copy /Y "public.pre-save-sheet-leave\info.html" "public\info.html" >nul
if exist "src\services\saveSheetLeaveGate.ts" del /F /Q "src\services\saveSheetLeaveGate.ts" >nul
echo Restored save-sheet-leave (before asking before leaving an unsaved stamp sheet).
endlocal
