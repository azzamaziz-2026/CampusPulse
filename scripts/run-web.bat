@echo off
REM CampusPulse web app starter - Windows CMD wrapper
REM Usage: run-web.bat [port]   (run from anywhere - paths are relative to this file)
setlocal
REM project root = parent of the scripts\ folder this file lives in
for %%I in ("%~dp0..") do set "ROOT=%%~fI"
cd /d "%ROOT%"

set PORT=8080
if not "%~1"=="" set PORT=%~1

echo ==^> CampusPulse web app

javac -encoding UTF-8 -d out backend\src\campuspulse\Main.java backend\src\campuspulse\CampusPulseApp.java backend\src\campuspulse\Phase3Test.java backend\src\campuspulse\Phase4Test.java backend\src\campuspulse\Phase5_5Test.java backend\src\campuspulse\SeedData.java backend\src\campuspulse\ai\*.java backend\src\campuspulse\exception\*.java backend\src\campuspulse\manager\*.java backend\src\campuspulse\model\*.java backend\src\campuspulse\storage\*.java backend\src\campuspulse\server\*.java
if errorlevel 1 (
    echo Compilation failed - see javac output above.
    pause
    exit /b 1
)

echo ==^> Starting web server on port %PORT% ...
java -cp out campuspulse.server.WebMain %PORT%
pause
