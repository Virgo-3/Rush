@echo off
setlocal
title Rush - Local AI
pushd "%~dp0" || exit /b 1
set "url=http://127.0.0.1:49327"
set "model=qwen2.5-1.5b-instruct-q4_k_m.gguf"
set "runtime=llama-b13170.zip"
set "noBrowser="
if /i "%~1"=="--no-browser" set "noBrowser=1"
if not exist ".rush-ai\web" mkdir ".rush-ai\web"
if exist "index.html" (
  for %%F in (index.html style.css motion.js model.js director.js storage.js art.js studio.js renderer.js playback.js direction-ui.js seedance-media.js inspiration.js seedance-inputs.js seedance.js dialogs.js) do (
    copy /y "%%F" ".rush-ai\web\%%F" >nul || goto failed
  )
) else (
  copy /y "Rush.html" ".rush-ai\web\index.html" >nul || goto failed
)

curl.exe -fs --noproxy "*" --max-time 2 "%url%/v1/models" | findstr.exe /l "rush-qwen" >nul
if not errorlevel 1 (
  echo Rush is already running at %url%/
  if not defined noBrowser start "" "%url%/"
  goto done
)

echo Rush runs locally. First launch downloads about 1.15 GB if the AI files are missing.
if not exist ".rush-ai\bin\llama-server.exe" (
  call :fetch "%runtime%" "https://github.com/ggml-org/llama.cpp/releases/download/b13170/llama-b13170-bin-win-cpu-x64.zip" "a4b0fa83f3cea21eec1239c8739ec1494fcfcbf3e5d5a6f62942146d0bf4e780" || goto failed
  if not exist ".rush-ai\bin" mkdir ".rush-ai\bin"
  tar.exe -xf ".rush-ai\%runtime%" -C ".rush-ai\bin" || goto failed
)
call :fetch "%model%" "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/91cad51170dc346986eccefdc2dd33a9da36ead9/qwen2.5-1.5b-instruct-q4_k_m.gguf" "6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e" || goto failed

echo Opening Rush at %url%/
echo Keep this window open while using AI. Press Ctrl+C here to stop.
if not defined noBrowser start "" /min powershell.exe -NoProfile -WindowStyle Hidden -Command "for ($i=0; $i -lt 60; $i++) { try { $r=Invoke-RestMethod '%url%/v1/models' -TimeoutSec 2; if ($r.data.id -contains 'rush-qwen') { Start-Process '%url%/'; exit } } catch {} Start-Sleep -Milliseconds 500 }"
".rush-ai\bin\llama-server.exe" -m ".rush-ai\%model%" --host 127.0.0.1 --port 49327 --path ".rush-ai\web" --cors-origins "%url%" --no-cors-credentials --offline --no-agent --no-slots --parallel 1 -c 4096 -t 6 --alias rush-qwen --no-warmup --sleep-idle-seconds 300 --verbosity 2
if errorlevel 1 goto failed
goto done

:fetch
if not exist ".rush-ai\%~1" (
  echo Downloading %~1
  curl.exe -fL --proto "=https" --retry 2 --progress-bar -o ".rush-ai\%~1.part" "%~2" || exit /b 1
  ren ".rush-ai\%~1.part" "%~1" || exit /b 1
)
echo Verifying %~1
certutil.exe -hashfile ".rush-ai\%~1" SHA256 | findstr.exe /i /x /l "%~3" >nul
if errorlevel 1 (
  echo Checksum failed. Remove .rush-ai\%~1 and retry.
  exit /b 1
)
exit /b 0

:failed
echo Rush could not start. Check the message above or open the HTML file for basic commands.
if not defined noBrowser pause
popd
exit /b 1

:done
popd
exit /b 0
