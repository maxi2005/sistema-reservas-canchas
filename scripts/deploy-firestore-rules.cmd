@echo off
cd /d "%~dp0.."
echo.
echo === SportBook: publicar reglas de Firestore ===
echo Proyecto: sportbook-app-5eec0
echo.

npx firebase login:list 2>nul | findstr /C:"No authorized" >nul
if %errorlevel%==0 (
  echo Abriendo login de Firebase en el navegador...
  echo Inicia sesion con la cuenta de administrador del proyecto.
  echo.
  call npx firebase login
  if errorlevel 1 (
    echo Error en login. Intenta de nuevo.
    pause
    exit /b 1
  )
)

echo.
echo Publicando reglas desde firestore.rules ...
call npx firebase deploy --only firestore:rules --project sportbook-app-5eec0
if errorlevel 1 (
  echo.
  echo Fallo al publicar reglas.
  pause
  exit /b 1
)

echo.
echo Reglas publicadas correctamente.
pause
