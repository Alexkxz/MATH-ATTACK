@echo off
setlocal
chcp 65001 >nul
title Math Attack - Abrir Panel
color 0B
cd /d "%~dp0"

set "ROOT=%~dp0"
set "PANEL_PS1=%ROOT%Panel-Control.ps1"
set "SERVER_JS=%ROOT%server.js"
set "GAME_HTML=%ROOT%math-attack.html"
set "TEACHER_HTML=%ROOT%maestro.html"
set "RANKING_HTML=%ROOT%ranking.html"
set "HOTSPOT_PS1=%ROOT%hotspot.ps1"
set "RUNTIME_ROOT=%ROOT%.runtime"
set "TEMP_ROOT=%ROOT%temp"
set "BOOTSTRAP_LOG=%ROOT%panel-bootstrap.log"
set "NODE_VERSION=22.13.1"
set "NODE_ARCH=win-x64"
set "LOCAL_NODE_DIR="
set "NODE_CMD="
set "NPM_CMD="

if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" set "NODE_ARCH=win-arm64"
set "EXPECTED_NODE_DIR=%RUNTIME_ROOT%\node-v%NODE_VERSION%-%NODE_ARCH%"

>>"%BOOTSTRAP_LOG%" echo.
>>"%BOOTSTRAP_LOG%" echo ============================================================
>>"%BOOTSTRAP_LOG%" echo [Bootstrap] Inicio %date% %time%

call :stage 1/6 "Validando archivos base"
call :check_required "%PANEL_PS1%" "Panel-Control.ps1"
if errorlevel 1 goto :fail
call :check_required "%SERVER_JS%" "server.js"
if errorlevel 1 goto :fail
call :check_required "%GAME_HTML%" "math-attack.html"
if errorlevel 1 goto :fail
call :check_required "%TEACHER_HTML%" "maestro.html"
if errorlevel 1 goto :fail

if not exist "%RANKING_HTML%" (
    >>"%BOOTSTRAP_LOG%" echo [Aviso] Falta ranking.html
)

if not exist "%HOTSPOT_PS1%" (
    >>"%BOOTSTRAP_LOG%" echo [Aviso] Falta hotspot.ps1
)

call :stage 2/6 "Buscando runtime local de Node.js"
call :find_runtime
if not defined LOCAL_NODE_DIR (
    call :stage 3/6 "Descargando runtime portable de Node.js"
    call :download_runtime
    if errorlevel 1 goto :fail
    call :stage 4/6 "Detectando runtime descargada"
    call :find_runtime
)
if defined LOCAL_NODE_DIR (
    >>"%BOOTSTRAP_LOG%" echo [Runtime] %LOCAL_NODE_DIR%
)

if not defined LOCAL_NODE_DIR (
    color 0C
    echo  Error: no se pudo preparar la runtime local de Node.js.
    echo.
    pause
    exit /b 1
)

set "NODE_CMD=%LOCAL_NODE_DIR%\node.exe"
set "NPM_CMD=%LOCAL_NODE_DIR%\npm.cmd"
set "MATH_ATTACK_NODE_DIR=%LOCAL_NODE_DIR%"
set "MATH_ATTACK_NODE_EXE=%NODE_CMD%"
set "MATH_ATTACK_NPM_CMD=%NPM_CMD%"
set "PATH=%LOCAL_NODE_DIR%;%PATH%"

call :stage 5/6 "Validando runtime y dependencias"
%NODE_CMD% --version >nul
>>"%BOOTSTRAP_LOG%" %NODE_CMD% --version

:: Algunas politicas de Windows pueden impedir que Node portable resuelva
:: la ruta de esta carpeta. Si falla la prueba real, usar Node del sistema.
%NODE_CMD% -e "require('fs').realpathSync(process.cwd())" >nul 2>&1
if errorlevel 1 (
    where node.exe >nul 2>&1
    if errorlevel 1 (
        color 0C
        echo  Error: la runtime portable de Node.js no puede ejecutarse en esta PC.
        echo  Tampoco se encontro Node.js instalado en el sistema.
        echo.
        >>"%BOOTSTRAP_LOG%" echo [Error] Runtime portable no ejecutable y Node del sistema ausente
        pause
        exit /b 1
    )
    echo  La runtime portable no pudo ejecutarse; usando Node.js del sistema.
    >>"%BOOTSTRAP_LOG%" echo [Aviso] Se usara Node.js del sistema como respaldo
    set "NODE_CMD=node.exe"
    set "NPM_CMD=npm.cmd"
    set "MATH_ATTACK_USE_SYSTEM_NODE=1"
    set "MATH_ATTACK_NODE_DIR="
    set "MATH_ATTACK_NODE_EXE="
    set "MATH_ATTACK_NPM_CMD="
)

call :ensure_dependency_ws
if errorlevel 1 goto :fail

call :verify_server
if errorlevel 1 goto :fail

call :stage 6/6 "Verificando servidor y abriendo panel"
>>"%BOOTSTRAP_LOG%" echo [Bootstrap] Verificacion completa %date% %time%
powershell -WindowStyle Hidden -NoProfile -ExecutionPolicy Bypass -File "%PANEL_PS1%" >>"%BOOTSTRAP_LOG%" 2>&1
set "PANEL_EXIT=%ERRORLEVEL%"
if not "%PANEL_EXIT%"=="0" (
    color 0C
    echo.
    echo  No se pudo abrir el Panel de Control (codigo %PANEL_EXIT%).
    echo  Revisa el registro para ver el detalle:
    echo    "%BOOTSTRAP_LOG%"
    >>"%BOOTSTRAP_LOG%" echo [Error] Panel-Control.ps1 termino con codigo %PANEL_EXIT%
    pause
)
exit /b %PANEL_EXIT%

:stage
title Math Attack - %~2
>>"%BOOTSTRAP_LOG%" echo [Etapa %~1] %~2
exit /b 0

:check_required
if exist "%~1" exit /b 0
color 0C
echo  Error: no se encontro %~2 en esta carpeta.
echo  Copia completa esperada:
echo    %ROOT%
echo.
>>"%BOOTSTRAP_LOG%" echo [Error] Falta %~2
exit /b 1

:find_runtime
set "LOCAL_NODE_DIR="
if exist "%EXPECTED_NODE_DIR%\node.exe" set "LOCAL_NODE_DIR=%EXPECTED_NODE_DIR%"
exit /b 0

:download_runtime
set "NODE_ZIP=node-v%NODE_VERSION%-%NODE_ARCH%.zip"
set "NODE_URL=https://nodejs.org/dist/v%NODE_VERSION%/%NODE_ZIP%"
set "NODE_ZIP_PATH=%TEMP_ROOT%\%NODE_ZIP%"

if not exist "%RUNTIME_ROOT%" mkdir "%RUNTIME_ROOT%"
if not exist "%TEMP_ROOT%" mkdir "%TEMP_ROOT%"

color 0B
if exist "%NODE_ZIP_PATH%" (
    echo  Se encontro una descarga previa de Node.js; se validara antes de usarla.
    >>"%BOOTSTRAP_LOG%" echo [Descarga] Reutilizando ZIP existente: %NODE_ZIP_PATH%
    goto :verify_node_zip
)

echo  Descargando componentes iniciales...
>>"%BOOTSTRAP_LOG%" echo [Descarga] %NODE_URL%

powershell -ExecutionPolicy Bypass -NoProfile -Command ^
  "& { try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -Uri '%NODE_URL%' -OutFile '%NODE_ZIP_PATH%' -UseBasicParsing; Write-Host '  Descarga completada.' } catch { Write-Host $_.Exception.Message; exit 1 } }"
if errorlevel 1 (
    color 0C
    echo  Error: no se pudo descargar la runtime local de Node.js.
    echo  Verifica internet o copia la carpeta .runtime desde una maquina que ya funcione.
    echo.
    >>"%BOOTSTRAP_LOG%" echo [Error] No se pudo descargar la runtime local
    pause
    exit /b 1
)

:verify_node_zip
>>"%BOOTSTRAP_LOG%" echo [Runtime] Verificando SHA256 oficial del ZIP...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "& { try { $ErrorActionPreference='Stop'; $file='%NODE_ZIP%'; $base='https://nodejs.org/dist/v%NODE_VERSION%/'; $sum=Invoke-RestMethod -Uri ($base+'SHASUMS256.txt'); $line=($sum -split '\r?\n' | Where-Object { $_ -match ('^[0-9a-fA-F]{64}\s+\*?' + [regex]::Escape($file) + '$') } | Select-Object -First 1); if (-not $line) { throw 'No se encontro el SHA256 oficial para el ZIP' }; $expected=($line -split '\s+')[0]; $actual=(Get-FileHash -LiteralPath '%NODE_ZIP_PATH%' -Algorithm SHA256).Hash; if ($actual -ne $expected) { throw 'El SHA256 descargado no coincide con el oficial' }; Write-Output ('[Runtime] SHA256 validado: ' + $actual); Expand-Archive -LiteralPath '%NODE_ZIP_PATH%' -DestinationPath '%RUNTIME_ROOT%' -Force; Write-Output '[Runtime] Extraccion completada' } catch { Write-Error $_.Exception.Message; exit 1 } }" >>"%BOOTSTRAP_LOG%" 2>&1
if errorlevel 1 (
    color 0C
    echo  Error: no se pudo validar o extraer Node.js.
    echo  Revisa la conexion y el registro para ver el detalle.
    >>"%BOOTSTRAP_LOG%" echo [Error] Fallo la validacion oficial SHA256 o la extraccion de Node.js
    pause
    exit /b 1
)

if exist "%NODE_ZIP_PATH%" del "%NODE_ZIP_PATH%" >nul 2>&1
exit /b 0

:ensure_dependency_ws
if exist "%ROOT%node_modules\ws\package.json" (
    >>"%BOOTSTRAP_LOG%" echo [WS] Ya estaba lista
    exit /b 0
)

echo  Preparando componentes iniciales...
>>"%BOOTSTRAP_LOG%" echo [WS] Instalando ws
call "%NPM_CMD%" install ws@8.21.0 --no-save --no-package-lock --omit=dev --omit=optional --no-fund --no-audit >>"%BOOTSTRAP_LOG%" 2>&1
if exist "%ROOT%node_modules\ws\package.json" (
    >>"%BOOTSTRAP_LOG%" echo [WS] Instalada correctamente
    exit /b 0
)

color 0C
echo  Error: no se pudo instalar la dependencia ws.
echo  El detalle de npm quedo registrado en el log.
echo  Verifica conexion a internet o permisos de escritura en esta carpeta.
echo  Revisa el log:
echo    %BOOTSTRAP_LOG%
echo.
>>"%BOOTSTRAP_LOG%" echo [Error] Fallo instalacion ws
pause
exit /b 1

:verify_server
pushd "%ROOT%" >nul
%NODE_CMD% -e "const fs=require('fs'); const vm=require('vm'); new vm.Script(fs.readFileSync('server.js','utf8'),{filename:'server.js'});" >nul
if errorlevel 1 (
    popd >nul
    color 0C
    echo  Error: server.js tiene un problema de sintaxis y no se puede iniciar asi.
    echo  Revisa el archivo server.js antes de continuar.
    echo.
    >>"%BOOTSTRAP_LOG%" echo [Error] server.js no paso verificacion de sintaxis
    pause
    exit /b 1
)
popd >nul
>>"%BOOTSTRAP_LOG%" echo [Servidor] Verificado correctamente
exit /b 0

:fail
color 0C
echo  No fue posible dejar el panel listo.
echo  Revisa el log:
echo    %BOOTSTRAP_LOG%
echo.
>>"%BOOTSTRAP_LOG%" echo [Bootstrap] Fallo general %date% %time%
pause
exit /b 1

