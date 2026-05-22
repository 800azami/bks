@echo off
chcp 65001 >nul
cd /d "%~dp0"

set "NODE_EXE="

REM 1) 通常の Node.js（PATH に入っている場合）
where node >nul 2>&1
if %errorlevel%==0 (
  set "NODE_EXE=node"
  goto run
)

REM 2) よくあるインストール場所
if exist "%ProgramFiles%\nodejs\node.exe" (
  set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
  goto run
)
if exist "%ProgramFiles(x86)%\nodejs\node.exe" (
  set "NODE_EXE=%ProgramFiles(x86)%\nodejs\node.exe"
  goto run
)
if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" (
  set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
  goto run
)

REM 3) Cursor 付属の Node（開発用・最後の手段）
if exist "%LOCALAPPDATA%\Programs\cursor\resources\app\resources\helpers\node.exe" (
  set "NODE_EXE=%LOCALAPPDATA%\Programs\cursor\resources\app\resources\helpers\node.exe"
  goto run
)

echo.
echo [エラー] Node.js が見つかりません。
echo.
echo 次のどちらかを行ってください:
echo   A) https://nodejs.org/ から LTS をインストール（推奨）
echo      インストール後、PC を再起動してからこのファイルを再実行
echo   B) 手入力だけ試す: index.html を右クリック → ブラウザで開く
echo.
pause
exit /b 1

:run
echo Node: %NODE_EXE%
echo 蔵書アプリ: http://localhost:3000
echo 終了するにはこの黒い画面を閉じるか Ctrl+C
echo.
"%NODE_EXE%" serve.js
pause
