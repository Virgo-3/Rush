@echo off
setlocal
title Rush - Seedance 2.5
pushd "%~dp0" || exit /b 1
if not exist "seedance-server.cjs" goto failed
if not exist "seedance-storage.cjs" goto failed
if not exist "seedance-media.js" goto failed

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
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; function Read-RushSecret($label) { $k=Read-Host $label -AsSecureString; if (!$k.Length) {exit 1}; try { [System.Net.NetworkCredential]::new('', $k).Password } finally { $k.Dispose() } }; if (-not $env:ARK_API_KEY) { $env:ARK_API_KEY=Read-RushSecret 'BytePlus ModelArk API key'; if (-not $env:RUSH_TOS_BUCKET) { $env:RUSH_TOS_BUCKET=Read-Host 'Private BytePlus TOS bucket for local video uploads (Enter to skip)' } }; if ($env:RUSH_TOS_BUCKET) { if (-not $env:RUSH_TOS_REGION) { $env:RUSH_TOS_REGION=Read-Host 'TOS region (Enter for ap-southeast-1)' }; if (-not $env:RUSH_TOS_ACCESS_KEY_ID) { $env:RUSH_TOS_ACCESS_KEY_ID=Read-RushSecret 'TOS access key ID' }; if (-not $env:RUSH_TOS_SECRET_ACCESS_KEY) { $env:RUSH_TOS_SECRET_ACCESS_KEY=Read-RushSecret 'TOS secret access key' } }; & $env:runtime 'seedance-server.cjs'; exit $LASTEXITCODE"
if errorlevel 1 goto failed
popd
exit /b 0

:failed
echo Seedance could not start. Local previews are still available.
pause
popd
exit /b 1
