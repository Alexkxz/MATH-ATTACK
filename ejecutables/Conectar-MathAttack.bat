@echo off
setlocal
:: Busca el servidor desde esta computadora, registra el diagnostico local y abre el navegador.
:: STA permite que la ventana de progreso de Windows Forms funcione correctamente.
for /f "usebackq delims=" %%D in (`powershell.exe -NoLogo -NoProfile -Command "[Environment]::GetFolderPath('Desktop')"`) do set "MA_DESKTOP=%%D"
powershell.exe -NoLogo -NoProfile -STA -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0Conectar-MathAttack.ps1"
if defined MA_DESKTOP if exist "%MA_DESKTOP%\diagnostico-conexion.log" start "" notepad.exe "%MA_DESKTOP%\diagnostico-conexion.log"
endlocal
