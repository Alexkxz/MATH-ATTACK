$ErrorActionPreference = 'Stop'
$panelPath = Join-Path (Split-Path $PSScriptRoot -Parent) 'Panel-Control.ps1'
$tokens = $null
$errors = $null
$ast = [Management.Automation.Language.Parser]::ParseFile($panelPath, [ref]$tokens, [ref]$errors)
if ($errors.Count) { throw ($errors | Out-String) }

# Cargar solo funciones: no abrir el panel, modificar firewall ni ejecutar Node.
$names = @('Start-PanelWork', 'Receive-PanelWork', 'Get-LocalIP', 'Test-LocalPort8080',
    'Test-LanGateway', 'Start-NetworkHealthCheck', 'Request-GracefulServerStop', 'Start-Server')
foreach ($name in $names) {
    $definition = $ast.Find({ param($item)
        $item -is [Management.Automation.Language.FunctionDefinitionAst] -and $item.Name -eq $name
    }.GetNewClosure(), $false)
    if (-not $definition) { throw "Falta funcion: $name" }
    . ([scriptblock]::Create($definition.Extent.Text))
}
$script:panelWork = @{}
function Assert($condition, $message) { if (-not $condition) { throw $message } }
function Wait-Work($name) {
    $deadline = [datetime]::Now.AddSeconds(12)
    do {
        $result = Receive-PanelWork $name
        if ($result) { return $result }
        Start-Sleep -Milliseconds 20
    } while ([datetime]::Now -lt $deadline)
    throw "Timeout: $name"
}

try {
    # Un trabajador lento debe devolver el control antes de terminar y no duplicarse.
    $watch = [Diagnostics.Stopwatch]::StartNew()
    Start-PanelWork 'slow' { param($value) Start-Sleep -Milliseconds 1200; $value } @('ok')
    $watch.Stop()
    Assert ($watch.ElapsedMilliseconds -lt 900) 'El inicio del trabajador bloqueo al llamador'
    Start-PanelWork 'slow' { throw 'No debe ejecutarse' }
    $heartbeats = 0
    while (-not $script:panelWork.slow.Handle.IsCompleted) { $heartbeats++; Start-Sleep -Milliseconds 20 }
    $result = Wait-Work 'slow'
    Assert ($heartbeats -gt 10 -and $result.Value[-1] -eq 'ok' -and -not $result.Error) 'El trabajador no dejo atender otros eventos'

    Start-PanelWork 'failure' { throw 'fallo controlado' }
    $result = Wait-Work 'failure'
    Assert ($result.Error -match 'fallo controlado') 'No se propago el error del trabajador'
    Assert (-not $script:panelWork.ContainsKey('failure')) 'No se libero el trabajador'

    # Verificar el bucle real de Windows Forms, sin abrir una ventana.
    Add-Type -AssemblyName System.Windows.Forms
    $context = New-Object Windows.Forms.ApplicationContext
    $timer = New-Object Windows.Forms.Timer
    $timer.Interval = 30
    $script:tickCount = 0
    $script:uiResult = $null
    $timer.add_Tick({
        $script:tickCount++
        $result = Receive-PanelWork 'ui-test'
        if ($result) { $script:uiResult = $result; $context.ExitThread() }
        if ($script:tickCount -gt 200) { $context.ExitThread() }
    })
    try {
        Start-PanelWork 'ui-test' { Start-Sleep -Milliseconds 1200; 'listo' }
        $timer.Start()
        [Windows.Forms.Application]::Run($context)
        Assert ($script:tickCount -gt 15 -and $script:uiResult.Value[-1] -eq 'listo') 'Windows Forms no atendio eventos durante la espera'
    } finally { $timer.Stop(); $timer.Dispose(); $context.Dispose() }

    $script:hotspotActivo = $false
    Start-NetworkHealthCheck
    $result = Wait-Work 'network'
    Assert (-not $result.Error) "Diagnostico de red: $($result.Error)"
    Assert ($result.Value[-1].LocalIP -match '^\d+\.\d+\.\d+\.\d+$') 'IP de red invalida'

    # Simular cierre lento sin contactar el servidor real ni sus datos.
    Add-Type -TypeDefinition @'
public class PanelTestProcess {
    public bool HasExited { get; set; }
    public bool Killed { get; set; }
    public bool Graceful { get; set; }
    public bool WaitForExit(int milliseconds) {
        System.Threading.Thread.Sleep(1200);
        HasExited = Graceful;
        return HasExited;
    }
    public void Kill() { Killed = true; HasExited = true; }
}
'@
    $originalStartWork = ${function:Start-PanelWork}
    function Invoke-WebRequest { param($Uri, $Method, $Headers, $TimeoutSec, [switch]$UseBasicParsing, $ErrorAction) }
    function Start-PanelWork($name, [scriptblock]$body, $arguments = @(), $functions = @()) {
        & $originalStartWork $name $body $arguments ($functions + 'Invoke-WebRequest')
    }
    function Write-Log($text, $color) {}
    $C = @{ YELLOW = $null; BLUE = $null }
    $script:restartTimer = New-Object PSObject
    $script:restartTimer | Add-Member ScriptMethod Stop {}
    $script:btnStop = [pscustomobject]@{ Enabled = $true }
    $script:lblStatusDot = [pscustomobject]@{ Text = '' }
    $script:serverShutdownToken = 'test'
    foreach ($graceful in @($true, $false)) {
        $global:serverProcess = New-Object PanelTestProcess
        $global:serverProcess.Graceful = $graceful
        $watch.Restart()
        Request-GracefulServerStop
        $watch.Stop()
        Assert ($watch.ElapsedMilliseconds -lt 900) 'El boton detener quedo bloqueado'
        Assert (-not $script:btnStop.Enabled) 'Se permiten solicitudes de cierre duplicadas'
        $result = Wait-Work 'stop'
        Assert (-not $result.Error) "Error de cierre: $($result.Error)"
        Assert ($global:serverProcess.HasExited) 'El proceso simulado no termino'
        Assert ($global:serverProcess.Killed -eq (-not $graceful)) 'No se respeto el cierre ordenado'
    }
    $global:serverProcess = $null
    $script:btnStart = [pscustomobject]@{ Enabled = $true }
    $scriptDir = Split-Path $panelPath -Parent
    function Test-NodeInstalled { return $false }
    function Test-IsAdmin { return $false }
    function Get-PortableNodeDir {}
    function Get-PreferredNodePath {}
    function Set-Firewall8080Rule { throw 'No debe cambiar firewall' }
    function Clear-Port8080 { throw 'No debe tocar procesos' }
    Start-Server
    $result = Wait-Work 'start'
    Assert ($result.Error -match 'Node.js no esta listo') 'No se detecto el error de preparacion'
    'OK: sintaxis, trabajadores sin bloqueo, diagnostico LAN, cierre ordenado/forzado y errores de arranque.'
} finally {
    foreach ($work in @($script:panelWork.Values)) {
        try { $work.Worker.Stop() } catch {}
        $work.Worker.Dispose()
    }
    $global:serverProcess = $null
}
