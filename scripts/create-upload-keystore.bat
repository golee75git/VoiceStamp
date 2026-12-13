@echo off
setlocal EnableExtensions
REM VoiceStamp Play 업로드 keystore 생성 (저장소 밖 기본 경로)
REM 요구: JDK keytool (Android Studio JBR 또는 JAVA_HOME)

set "OUT_DIR=C:\VoiceStamp-secrets"
set "KS_FILE=%OUT_DIR%\voicestamp-upload.jks"
set "PROPS_FILE=%OUT_DIR%\voicestamp-upload.properties"
set "ALIAS=voicestamp-upload"
set "VALIDITY=10000"

where keytool >nul 2>&1
if errorlevel 1 (
  if defined JAVA_HOME if exist "%JAVA_HOME%\bin\keytool.exe" (
    set "KEYTOOL=%JAVA_HOME%\bin\keytool.exe"
  ) else if exist "%LOCALAPPDATA%\Programs\Android Studio\jbr\bin\keytool.exe" (
    set "KEYTOOL=%LOCALAPPDATA%\Programs\Android Studio\jbr\bin\keytool.exe"
  ) else if exist "%ProgramFiles%\Android\Android Studio\jbr\bin\keytool.exe" (
    set "KEYTOOL=%ProgramFiles%\Android\Android Studio\jbr\bin\keytool.exe"
  ) else (
    echo [ERROR] keytool not found. Install JDK or Android Studio JBR, then retry.
    exit /b 1
  )
) else (
  set "KEYTOOL=keytool"
)

if not exist "%OUT_DIR%" mkdir "%OUT_DIR%"
if exist "%KS_FILE%" (
  echo [ERROR] Already exists: %KS_FILE%
  echo Delete or rename it before regenerating. Losing this key blocks Play updates.
  exit /b 1
)

echo.
echo === VoiceStamp upload keystore ===
echo Output: %KS_FILE%
echo Alias:  %ALIAS%
echo.
echo Passwords are NOT printed. Store them in a password manager + offline backup.
echo.

set /p "STORE_PASS=Keystore password: "
if "%STORE_PASS%"=="" (
  echo [ERROR] Empty password.
  exit /b 1
)
set /p "KEY_PASS=Key password (Enter = same as keystore): "
if "%KEY_PASS%"=="" set "KEY_PASS=%STORE_PASS%"

"%KEYTOOL%" -genkeypair -v ^
  -keystore "%KS_FILE%" ^
  -storetype JKS ^
  -alias "%ALIAS%" ^
  -keyalg RSA ^
  -keysize 2048 ^
  -validity %VALIDITY% ^
  -storepass "%STORE_PASS%" ^
  -keypass "%KEY_PASS%" ^
  -dname "CN=VoiceStamp, OU=Mobile, O=VoiceStamp, L=Seoul, ST=Seoul, C=KR"

if errorlevel 1 (
  echo [ERROR] keytool failed.
  exit /b 1
)

> "%PROPS_FILE%" (
  echo # VoiceStamp Play upload key — DO NOT COMMIT
  echo storeFile=%KS_FILE:\=/%
  echo storePassword=^<FILL_OR_USE_PASSWORD_MANAGER^>
  echo keyAlias=%ALIAS%
  echo keyPassword=^<FILL_OR_USE_PASSWORD_MANAGER^>
)

echo.
echo [OK] Created:
echo   %KS_FILE%
echo   %PROPS_FILE%  (password placeholders — fill offline)
echo.
echo Next:
echo   1. Backup %OUT_DIR% to encrypted vault / offline drive
echo   2. eas login
echo   3. eas credentials  ^(Android / production — upload keystore^)
echo   4. eas build --profile production --platform android
echo.
echo See docs\PLAY-STORE-QA.md and docs\RELEASE-CHANNELS.md
exit /b 0
