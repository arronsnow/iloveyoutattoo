@echo off
setlocal
pushd "%~dp0" || exit /b 1
echo I Love You Tattoo - Firebase staging
echo This publishes the staging site, backend and private rules to ilytattoo-staging.
echo Public pages and published photos will be visible. Usage may incur charges.
echo The live domain, billing account and owner records will stay unchanged.
choice /C YN /N /M "Publish staging now? [Y/N] "
if errorlevel 2 goto cancelled
if not errorlevel 1 goto cancelled
node -e "const v=process.versions.node.split('.').map(Number);process.exit(v[0]===24&&v[1]>=12?0:1)"
if errorlevel 1 (
  echo Install Node.js 24.12 or newer in the 24.x series, then reopen this file.
  goto failed
)
call npm ci --include=dev || goto failed
call npm ci --prefix functions --include=dev || goto failed
node release.mjs --publish || goto failed
popd
pause
exit /b 0
:failed
echo Staging release did not finish. Review the last step above before retrying.
popd
pause
exit /b 1
:cancelled
popd
exit /b 0
