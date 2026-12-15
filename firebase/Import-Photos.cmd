@echo off
setlocal
pushd "%~dp0" || exit /b 1
echo I Love You Tattoo - original photos
echo Checks all 400 release files. Copies missing files to ilytattoo-staging.
echo Records verification in Firestore. No existing file or studio edit is replaced.
echo Storage and network usage may incur charges. No website will be deployed.
choice /C YN /N /M "Verify and import the original collection now? [Y/N] "
if errorlevel 2 goto cancelled
if not errorlevel 1 goto cancelled
node -e "const v=process.versions.node.split('.').map(Number);process.exit(v[0]===24&&v[1]>=12?0:1)"
if errorlevel 1 (
  echo Install Node.js 24.12 or newer in the 24.x series.
  goto failed
)
call npm ci --include=dev || goto failed
call npm ci --prefix functions --include=dev || goto failed
node prepare.mjs --hosted-staging || goto failed
node transfer.mjs --check || goto failed
if defined GOOGLE_APPLICATION_CREDENTIALS goto ready
if defined CLOUDSDK_CONFIG goto ready
if exist "%APPDATA%\gcloud\application_default_credentials.json" goto ready
where gcloud >nul 2>&1
if errorlevel 1 (
  echo Install the Google Cloud CLI and reopen this file.
  goto failed
)
echo Sign in to Google Cloud with an administrator for ilytattoo-staging.
echo This saves application default credentials on this Windows account.
choice /C YN /N /M "Continue to Google sign-in? [Y/N] "
if errorlevel 2 goto cancelled
if not errorlevel 1 goto cancelled
call gcloud auth application-default login --project=ilytattoo-staging || goto failed
:ready
node transfer.mjs --import || goto failed
popd
pause
exit /b 0
:failed
echo Import incomplete. Review the message above. Reopen this file to resume.
popd
pause
exit /b 1
:cancelled
popd
exit /b 0
