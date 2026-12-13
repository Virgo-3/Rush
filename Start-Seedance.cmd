@echo off
setlocal
title Rush - Seedance 2.5
pushd "%~dp0" || exit /b 1
if not exist "seedance-server.cjs" goto failed

set "runtime=.rush-ai\node-v24.24.0.exe"
if not exist ".rush-ai" mkdir ".rush-ai"
if not exist "%runtime%" (
  echo Downloading the Windows x64 runtime for Seedance...
  curl.exe -fL --proto "=https" --retry 2 --progress-bar -o "%runtime%.part" "https://nodejs.org/dist/v24.24.0/win-x64/node.exe" || goto failed
  move /y "%runtime%.part" "%runtime%" >nul || goto failed
)
certutil.exe -hashfile "%runtime%" SHA256 | findstr.exe /i /x /l "48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e" >nul
if errorlevel 1 (
  echo Runtime checksum failed. Remove %runtime% and try again.
  goto failed
)
echo Open Start-Rush.cmd to use the studio. BytePlus may charge for generated clips.
echo Your API key stays in this session. Close this window to disconnect.
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; if (-not $env:ARK_API_KEY) { $k=Read-Host 'BytePlus ModelArk API key' -AsSecureString; if (!$k.Length) {exit 1}; $env:ARK_API_KEY=[System.Net.NetworkCredential]::new('', $k).Password; $k.Dispose() }; & $env:runtime 'seedance-server.cjs'; exit $LASTEXITCODE"
if errorlevel 1 goto failed
popd
exit /b 0

:failed
echo Seedance could not start. Local previews are still available.
pause
popd
exit /b 1
