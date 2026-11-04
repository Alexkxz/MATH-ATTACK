param([switch]$Monitor, [string]$ServerIP)

# Busca el servidor de Math Attack en la red local probando el puerto 8080
# directamente desde PowerShell (sin pasar por el navegador), porque Chrome
# bloquea por seguridad que una pagina abierta como archivo escanee la red.
# Una vez encontrada la IP, abre el navegador ya apuntando directo a ella
# (eso si funciona, igual que cuando se escribe la URL a mano).

# Como el script corre con -WindowStyle Hidden (sin consola visible), un error no
# capturado lo mataria sin que el alumno viera nada — el navegador simplemente nunca
# se abriria. Por eso TODO el cuerpo va dentro de un try/catch con aviso visible.
Add-Type -AssemblyName Microsoft.VisualBasic
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$PORT = 8080
$historyDir = Join-Path $env:LOCALAPPDATA 'MathAttack'
if (-not (Test-Path $historyDir)) { New-Item -ItemType Directory -Path $historyDir -Force | Out-Null }
$historyFile = Join-Path $historyDir 'ultima-ip-cliente.txt'
$desktopPath = [Environment]::GetFolderPath('Desktop')
if (-not $desktopPath -or -not (Test-Path $desktopPath)) { $desktopPath = $historyDir }
$diagnosticFile = Join-Path $desktopPath 'diagnostico-conexion.log'
$script:diagnosticPath = $diagnosticFile
function Write-Diagnostico {
    param([string]$mensaje)
    try { "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss.fff')] $mensaje" | Out-File -LiteralPath $script:diagnosticPath -Append -Encoding utf8 } catch {}
}
function Write-PingSamples {
    param([string]$destino, [string]$tipo)
    $tiempos = @(); $estados = @()
    for ($i = 0; $i -lt 3; $i++) {
        try {
            $respuesta = (New-Object System.Net.NetworkInformation.Ping).Send($destino, 900)
            $estados += [string]$respuesta.Status
            if ($respuesta.Status -eq [System.Net.NetworkInformation.IPStatus]::Success) { $tiempos += [int]$respuesta.RoundtripTime }
        } catch { $estados += 'Error' }
    }
    $perdidos = 3 - $tiempos.Count
    if ($tiempos.Count) {
        $promedio = [Math]::Round((($tiempos | Measure-Object -Average).Average), 1)
        $maximo = ($tiempos | Measure-Object -Maximum).Maximum
        Write-Diagnostico "PING_$tipo destino=$destino recibidos=$($tiempos.Count)/3 perdidos=$perdidos promedio_ms=$promedio max_ms=$maximo estados=$($estados -join ',')"
    } else { Write-Diagnostico "PING_$tipo destino=$destino recibidos=0/3 perdidos=3 estados=$($estados -join ',') (ICMP puede estar bloqueado)" }
}
function Write-RedSnapshot {
    param([string]$ipServidor)
    try {
        $configuraciones = @(Get-NetIPConfiguration -ErrorAction Stop | Where-Object { $_.IPv4Address })
        $firmaRed = @($configuraciones | ForEach-Object { "$($_.InterfaceAlias):$($_.IPv4Address.IPAddress):$($_.IPv4DefaultGateway.NextHop)" }) -join ';'
        if ($script:lastNetworkFingerprint -and $firmaRed -ne $script:lastNetworkFingerprint) { Write-Diagnostico "CAMBIO_CONFIG_RED anterior='$($script:lastNetworkFingerprint)' actual='$firmaRed'" }
        $script:lastNetworkFingerprint = $firmaRed
        foreach ($config in $configuraciones) {
            Write-Diagnostico "INTERFAZ nombre='$($config.InterfaceAlias)' estado=$($config.NetAdapter.Status) IP=$($config.IPv4Address.IPAddress -join ',') gateway=$($config.IPv4DefaultGateway.NextHop -join ',')"
            foreach ($gateway in @($config.IPv4DefaultGateway.NextHop | Where-Object { $_ })) {
                Write-PingSamples -destino $gateway -tipo 'GATEWAY'
            }
        }
    } catch { Write-Diagnostico "INTERFACES no_disponible detalle=$($_.Exception.GetBaseException().Message)" }
    Write-PingSamples -destino $ipServidor -tipo 'SERVIDOR'
    try {
        $wifi = @(& netsh.exe wlan show interfaces 2>&1 | ForEach-Object { "$($_)".Trim() } | Where-Object { $_ -match '^\s*[^:]+:\s*' })
        if ($wifi.Count) { Write-Diagnostico "WLAN $($wifi -join ' | ')" } else { Write-Diagnostico 'WLAN netsh no devolvio campos de interfaz (adaptador desconectado o herramienta no disponible).' }
    } catch { Write-Diagnostico "WLAN no_disponible detalle=$($_.Exception.GetBaseException().Message)" }
    try {
        $eventos = @(Get-WinEvent -FilterHashtable @{ LogName='Microsoft-Windows-WLAN-AutoConfig/Operational'; StartTime=(Get-Date).AddMinutes(-2) } -MaxEvents 12 -ErrorAction Stop | Where-Object { $_.Level -le 3 } | Sort-Object TimeCreated)
        foreach ($evento in $eventos) {
            if (-not $script:loggedWlanEvents.ContainsKey([string]$evento.RecordId)) {
                $script:loggedWlanEvents[[string]$evento.RecordId] = $true
                $textoEvento = ($evento.Message -replace '[\r\n]+',' ').Trim()
                if ($textoEvento.Length -gt 350) { $textoEvento = $textoEvento.Substring(0,350) }
                Write-Diagnostico "EVENTO_WLAN hora=$($evento.TimeCreated.ToString('yyyy-MM-dd HH:mm:ss')) id=$($evento.Id) nivel=$($evento.LevelDisplayName) detalle='$textoEvento'"
            }
        }
    } catch {
        $detalleEventos = $_.Exception.GetBaseException().Message
        if ($detalleEventos -match '(?i)no se encontraron eventos|no events were found') { Write-Diagnostico 'EVENTOS_WLAN sin advertencias ni errores recientes.' }
        else { Write-Diagnostico "EVENTOS_WLAN no_disponibles detalle=$detalleEventos" }
    }
}

if ($Monitor) {
    Write-Diagnostico "Inicio de monitoreo continuo ip=$ServerIP cada=10s duracion_maxima=4h"
    $estadoAnterior = $null
    $script:lastNetworkFingerprint = ''
    $script:loggedWlanEvents = @{}
    $siguienteSnapshot = Get-Date
    $finMonitoreo = (Get-Date).AddHours(4)
    while ((Get-Date) -lt $finMonitoreo) {
        $reloj = [Diagnostics.Stopwatch]::StartNew()
        $estado = 'TCP_FALLO'
        $detalle = 'sin respuesta TCP'
        $cliente = $null
        try {
            $cliente = New-Object System.Net.Sockets.TcpClient
            $conexion = $cliente.ConnectAsync($ServerIP, $PORT)
            if ($conexion.Wait(2500) -and $cliente.Connected) {
                $estado = 'TCP_OK_HTTP_FALLO'
                $detalle = 'puerto TCP abierto'
                try {
                    $solicitud = [System.Net.HttpWebRequest]::Create("http://${ServerIP}:$PORT/")
                    $solicitud.Timeout = 2500; $solicitud.ReadWriteTimeout = 2500
                    $respuesta = $solicitud.GetResponse(); $codigo = [int]$respuesta.StatusCode; $respuesta.Close()
                    $estado = 'HTTP_OK_WS_FALLO'; $detalle = "HTTP status=$codigo; WebSocket sin comprobar"
                    $socketPrueba = New-Object System.Net.WebSockets.ClientWebSocket
                    try {
                        $uriWs = New-Object System.Uri("ws://${ServerIP}:$PORT/")
                        $tareaWs = $socketPrueba.ConnectAsync($uriWs, [Threading.CancellationToken]::None)
                        if ($tareaWs.Wait(2500) -and $socketPrueba.State -eq [System.Net.WebSockets.WebSocketState]::Open) {
                            $estado = 'HTTP_Y_WEBSOCKET_OK'; $detalle = "HTTP status=$codigo; WebSocket handshake correcto"
                            try { $cierreWs = $socketPrueba.CloseAsync([System.Net.WebSockets.WebSocketCloseStatus]::NormalClosure, 'diagnostic probe', [Threading.CancellationToken]::None); $cierreWs.Wait(500) } catch {}
                        } elseif ($tareaWs.IsFaulted -and $tareaWs.Exception) { $detalle = "HTTP status=$codigo; WebSocket fallo: $($tareaWs.Exception.GetBaseException().Message)" }
                        else { $detalle = "HTTP status=$codigo; WebSocket timeout 2500ms" }
                    } finally { $socketPrueba.Dispose() }
                } catch { $detalle = "HTTP fallo: $($_.Exception.GetBaseException().Message)" }
            } elseif ($conexion.IsFaulted -and $conexion.Exception) { $detalle = $conexion.Exception.GetBaseException().Message }
        } catch { $detalle = $_.Exception.GetBaseException().Message }
        finally { if ($cliente) { $cliente.Close(); $cliente.Dispose() }; $reloj.Stop() }
        $cambioEstado = $estado -ne $estadoAnterior
        if ($cambioEstado) {
            Write-Diagnostico "CAMBIO_CONEXION estado=$estado ip=$ServerIP duracion_ms=$($reloj.ElapsedMilliseconds) detalle=$detalle"
            $estadoAnterior = $estado
        }
        if ($cambioEstado -or (Get-Date) -ge $siguienteSnapshot) {
            Write-RedSnapshot -ipServidor $ServerIP
            $siguienteSnapshot = (Get-Date).AddMinutes(1)
            Write-Diagnostico "MUESTREO estado=$estado ip=$ServerIP duracion_ms=$($reloj.ElapsedMilliseconds)"
        }
        Start-Sleep -Seconds 10
    }
    Write-Diagnostico 'Fin de monitoreo: se cumplieron 4 horas.'
    exit 0
}

try {

Write-Diagnostico '--- Inicio de comprobacion Conectar-MathAttack ---'
Write-Diagnostico "Equipo=$env:COMPUTERNAME Usuario=$env:USERNAME Puerto=$PORT PowerShell=$($PSVersionTable.PSVersion)"

# Ventana con barra de progreso: sin esto el alumno no ve nada por varios
# segundos (el .bat corre con -WindowStyle Hidden) y puede pensar que no
# pasa nada y cerrarlo. Se muestra con Show() (no modal) y se refresca a
# mano con DoEvents() porque el script no corre un Application.Run().
$ventana = New-Object System.Windows.Forms.Form
$ventana.Text = 'Math Attack'
$ventana.Size = New-Object System.Drawing.Size(380, 140)
$ventana.StartPosition = 'CenterScreen'
$ventana.FormBorderStyle = 'FixedDialog'
$ventana.MaximizeBox = $false
$ventana.MinimizeBox = $false
$ventana.TopMost = $true

$etiqueta = New-Object System.Windows.Forms.Label
$etiqueta.Text = 'Buscando el servidor de Math Attack...'
$etiqueta.Size = New-Object System.Drawing.Size(340, 40)
$etiqueta.Location = New-Object System.Drawing.Point(20, 15)
$ventana.Controls.Add($etiqueta)

$barra = New-Object System.Windows.Forms.ProgressBar
$barra.Location = New-Object System.Drawing.Point(20, 60)
$barra.Size = New-Object System.Drawing.Size(340, 25)
$barra.Minimum = 0
$barra.Maximum = 100
$ventana.Controls.Add($barra)

$ventana.Show()
$ventana.Refresh()

function Update-Progreso {
    param([int]$valor, [string]$texto)
    # Si el alumno cierra la ventana a mano, los controles quedan
    # liberados; el escaneo debe poder seguir igual en segundo plano.
    try {
        $barra.Value = [Math]::Max(0, [Math]::Min(100, $valor))
        if ($texto) { $etiqueta.Text = $texto }
        [System.Windows.Forms.Application]::DoEvents()
    } catch {}
}

function Test-Puerto {
    param([string]$ip, [int]$port, [int]$timeoutMs = 600, [switch]$Registrar)
    $reloj = [Diagnostics.Stopwatch]::StartNew()
    $resultado = $false
    $detalle = 'sin respuesta'
    try {
        $client = New-Object System.Net.Sockets.TcpClient
        $task = $client.ConnectAsync($ip, $port)
        $ok = $task.Wait($timeoutMs) -and $client.Connected
        if ($ok) { $resultado = $true; $detalle = 'conexion TCP establecida' }
        elseif ($task.IsFaulted -and $task.Exception) { $detalle = $task.Exception.GetBaseException().Message }
        else { $detalle = "timeout despues de ${timeoutMs}ms" }
        $client.Close()
    } catch { $detalle = $_.Exception.GetBaseException().Message }
    finally { $reloj.Stop(); if ($Registrar) { Write-Diagnostico "TCP $ip`:$port resultado=$resultado duracion_ms=$($reloj.ElapsedMilliseconds) detalle=$detalle" } }
    return $resultado
}

function Get-RedesLocales {
    $virtualPattern = '(?i)(virtual|vmware|virtualbox|hyper-v|hyperv|vpn|tunnel|tailscale|hamachi|zerotier|wsl|bluetooth|loopback|docker|wireguard)'
    $redes = @()
    foreach ($adapter in [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
        if ($adapter.OperationalStatus -ne [System.Net.NetworkInformation.OperationalStatus]::Up) { continue }
        $nombre = "$($adapter.Name) $($adapter.Description)"
        if ($nombre -match $virtualPattern) { continue }
        try {
            $props = $adapter.GetIPProperties()
            $gateway = @($props.GatewayAddresses | Where-Object {
                $_.Address.AddressFamily -eq [System.Net.Sockets.AddressFamily]::InterNetwork -and
                $_.Address.ToString() -notmatch '^0\.0\.0\.0$'
            } | Select-Object -First 1)
            foreach ($unicast in $props.UnicastAddresses) {
                $ip = $unicast.Address.ToString()
                if ($unicast.Address.AddressFamily -ne [System.Net.Sockets.AddressFamily]::InterNetwork) { continue }
                if ($ip -match '^(127\.|169\.254\.|0\.)') { continue }
                $partes = $ip.Split('.')
                if ($partes.Count -ne 4) { continue }
                $redes += [PSCustomObject]@{
                    IP = $ip
                    Subred = "$($partes[0]).$($partes[1]).$($partes[2])"
                    Octeto = [int]$partes[3]
                    Gateway = if ($gateway.Count) { $gateway[0].Address.ToString() } else { '' }
                    Adaptador = $adapter.Name
                }
            }
        } catch {}
    }
    return $redes
}

function Test-ServidorWeb {
    param([string]$ip, [int]$port, [int]$timeoutMs = 1800)
    $reloj = [Diagnostics.Stopwatch]::StartNew()
    try {
        $request = [System.Net.HttpWebRequest]::Create("http://${ip}:$port/")
        $request.Method = 'GET'
        $request.Timeout = $timeoutMs
        $request.ReadWriteTimeout = $timeoutMs
        $response = $request.GetResponse()
        $status = [int]$response.StatusCode
        $response.Close()
        $reloj.Stop()
        Write-Diagnostico "HTTP ${ip}:$port resultado=OK status=$status duracion_ms=$($reloj.ElapsedMilliseconds)"
        return $true
    } catch {
        $reloj.Stop()
        $errorWeb = $_.Exception.GetBaseException().Message
        if ($_.Exception.Response) { $errorWeb += " status=$([int]$_.Exception.Response.StatusCode)"; $_.Exception.Response.Close() }
        Write-Diagnostico "HTTP ${ip}:$port resultado=FALLO duracion_ms=$($reloj.ElapsedMilliseconds) detalle=$errorWeb"
        return $false
    }
}

function Test-IPValida {
    param([string]$ip)
    $parsed = $null
    if (-not [System.Net.IPAddress]::TryParse($ip, [ref]$parsed)) { return $false }
    return $parsed.AddressFamily -eq [System.Net.Sockets.AddressFamily]::InterNetwork -and
        $ip -notmatch '^(127\.|169\.254\.|0\.)'
}

function Show-ErrorComunicacion {
    param([string]$detalle, [string]$redes)
    [Microsoft.VisualBasic.Interaction]::MsgBox(
        "No se pudo establecer comunicacion con el servidor de Math Attack.`r`n`r`n" +
        "$detalle`r`n`r`n" +
        "Red detectada en esta computadora:`r`n$redes`r`n`r`n" +
        "Verifica que ambas computadoras esten en el mismo Wi-Fi y que el servidor este ACTIVO.`r`n" +
        "No se abrira el navegador hasta comprobar el puerto 8080.`r`n`r`n" +
        "Registro de diagnostico:`r`n$diagnosticFile",
        'OKOnly,Exclamation', 'Math Attack - Error de red') | Out-Null
}

function Start-MonitorConexion {
    param([string]$ip)
    try {
        $pidFile = Join-Path $historyDir 'monitor-conexion.pid'
        if (Test-Path $pidFile) {
            $pidPrevio = 0
            if ([int]::TryParse((Get-Content $pidFile -Raw), [ref]$pidPrevio) -and (Get-Process -Id $pidPrevio -ErrorAction SilentlyContinue)) { return }
        }
        $argsMonitor = '-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "{0}" -Monitor -ServerIP "{1}"' -f $PSCommandPath, $ip
        $proceso = Start-Process -FilePath 'powershell.exe' -ArgumentList $argsMonitor -WindowStyle Hidden -PassThru
        $proceso.Id | Out-File -LiteralPath $pidFile -Encoding ascii -NoNewline
        Write-Diagnostico "Monitor iniciado pid=$($proceso.Id) ip=$ip"
    } catch { Write-Diagnostico "No se pudo iniciar monitor: $($_.Exception.Message)" }
}

# Prueba un lote de IPs en paralelo (sockets asincronicos) y devuelve la primera que responda
function Find-EnLote {
    param([string[]]$ips, [int]$port, [int]$timeoutMs = 600)
    $conexiones = $ips | ForEach-Object {
        $c = New-Object System.Net.Sockets.TcpClient
        [PSCustomObject]@{ IP = $_; Client = $c; Task = $c.ConnectAsync($_, $port) }
    }
    $encontrado = $null
    $limite = (Get-Date).AddMilliseconds($timeoutMs)
    while ((Get-Date) -lt $limite -and -not $encontrado) {
        foreach ($cx in $conexiones) {
            if ($cx.Task.IsCompleted -and -not $cx.Task.IsFaulted -and $cx.Client.Connected) {
                $encontrado = $cx.IP
                break
            }
        }
        if (-not $encontrado) { Start-Sleep -Milliseconds 40 }
    }
    foreach ($cx in $conexiones) { try { $cx.Client.Close(); $cx.Client.Dispose() } catch {} }
    return $encontrado
}

# Genera las IPs de una subred: primero cerca del octeto propio, luego las comunes, luego el resto
function Get-IPsSubred {
    param([string]$subred, [Nullable[int]]$octetoPropio)
    $orden = New-Object System.Collections.Generic.List[int]
    if ($null -ne $octetoPropio) {
        for ($d = 1; $d -le 30; $d++) {
            if ($octetoPropio - $d -ge 1)   { $orden.Add($octetoPropio - $d) }
            if ($octetoPropio + $d -le 254) { $orden.Add($octetoPropio + $d) }
        }
    }
    foreach ($o in 1,2,100,101,102,103,104,110,120,150,200,201,202,210,220,250,254) {
        if (-not $orden.Contains($o)) { $orden.Add($o) }
    }
    for ($i = 1; $i -le 254; $i++) { if (-not $orden.Contains($i)) { $orden.Add($i) } }
    return $orden | ForEach-Object { "$subred.$_" }
}

# ── 1. Candidatos rapidos: ultima IP usada + hotspot de Windows ──────────
$candidatos = @('192.168.137.1')
if (Test-Path $historyFile) {
    $previa = (Get-Content $historyFile -Raw -ErrorAction SilentlyContinue)
    if ($previa) { $previa = $previa.Trim() }
    if ($previa -and $candidatos -notcontains $previa) { $candidatos = @($previa) + $candidatos }
}
Write-Diagnostico "IPs candidatas iniciales=$($candidatos -join ',')"

Update-Progreso 5 'Probando conexiones recientes...'
$encontrado = $null
$direcciones = @()
foreach ($ip in $candidatos) {
    if (Test-Puerto -ip $ip -port $PORT -timeoutMs 800 -Registrar) { $encontrado = $ip; break }
}

# ── 2. Detectar subredes locales reales y escanearlas ────────────────────
if (-not $encontrado) {
    Update-Progreso 15 'Detectando redes locales...'
    $direcciones = Get-RedesLocales
    if ($direcciones.Count) {
        foreach ($dir in $direcciones) { Write-Diagnostico "Red local adaptador='$($dir.Adaptador)' IP=$($dir.IP) subred=$($dir.Subred).0/24 gateway=$($dir.Gateway)" }
    } else { Write-Diagnostico 'No se detectaron interfaces IPv4 locales activas.' }

    $subredes = @()
    foreach ($dir in $direcciones) {
        $subred = $dir.Subred
        if (-not ($subredes | Where-Object { $_.Subred -eq $subred })) {
            $subredes += [PSCustomObject]@{ Subred = $subred; Octeto = $dir.Octeto }
        }
    }
    if (-not $subredes) {
        $subredes = @(
            [PSCustomObject]@{ Subred = '192.168.1';   Octeto = $null }
            [PSCustomObject]@{ Subred = '192.168.0';   Octeto = $null }
            [PSCustomObject]@{ Subred = '192.168.137'; Octeto = $null }
        )
    }
    Write-Diagnostico "Subredes a explorar=$((@($subredes | ForEach-Object { $_.Subred }) -join ','))"

    $relojEscaneo = [Diagnostics.Stopwatch]::StartNew()
    $totalIPsTodas = $subredes.Count * 254
    $procesadas = 0
    foreach ($s in $subredes) {
        if ($encontrado) { break }
        $ips = Get-IPsSubred -subred $s.Subred -octetoPropio $s.Octeto
        for ($i = 0; $i -lt $ips.Count -and -not $encontrado; $i += 50) {
            $fin = [Math]::Min($i + 49, $ips.Count - 1)
            $encontrado = Find-EnLote -ips $ips[$i..$fin] -port $PORT -timeoutMs 600
            $procesadas += ($fin - $i + 1)
            $pct = 20 + [Math]::Round(($procesadas / [Math]::Max(1, $totalIPsTodas)) * 75)
            Update-Progreso $pct "Escaneando red $($s.Subred).0/24..."
        }
    }
    $relojEscaneo.Stop()
    Write-Diagnostico "Fin de busqueda automatica encontrado=$encontrado IPs_probadas=$procesadas duracion_seg=$([Math]::Round($relojEscaneo.Elapsed.TotalSeconds,1))"
    if (-not $encontrado) {
        foreach ($gateway in @($direcciones | Where-Object { $_.Gateway } | Select-Object -ExpandProperty Gateway -Unique)) {
            try {
                $ping = New-Object System.Net.NetworkInformation.Ping
                $respuesta = $ping.Send($gateway, 1200)
                Write-Diagnostico "Gateway $gateway ping=$($respuesta.Status) duracion_ms=$($respuesta.RoundtripTime)"
                $ping.Dispose()
            } catch { Write-Diagnostico "Gateway $gateway ping=ERROR detalle=$($_.Exception.GetBaseException().Message)" }
        }
    }
}

# ── 3. Resultado: conectar, o pedir la IP a mano ──────────────────────────
if ($encontrado) {
    Update-Progreso 96 "Verificando sitio web en $encontrado..."
    if (Test-ServidorWeb -ip $encontrado -port $PORT) {
        Update-Progreso 100 "Servidor encontrado en $encontrado"
        Write-Diagnostico "Resultado=SERVIDOR_ENCONTRADO ip=$encontrado apertura=navegador"
        $encontrado | Out-File $historyFile -Encoding utf8 -NoNewline
        Start-MonitorConexion -ip $encontrado
        Start-Sleep -Milliseconds 400
        try { $ventana.Close() } catch {}
        Start-Process "http://${encontrado}:$PORT/"
        exit 0
    }
    $redesTexto = ($direcciones | ForEach-Object { "$($_.IP) / $($_.Adaptador)" }) -join [Environment]::NewLine
    Write-Diagnostico "Resultado=TCP_ABIERTO_HTTP_FALLO ip=$encontrado"
    try { $ventana.Close() } catch {}
    Show-ErrorComunicacion "El puerto 8080 respondio, pero el sitio web no devolvio respuesta." $redesTexto
    exit 1
}

try { $ventana.Close() } catch {}
$redesTexto = ($direcciones | ForEach-Object { "$($_.IP) / $($_.Adaptador) / gateway $($_.Gateway)" }) -join [Environment]::NewLine
if (-not $redesTexto) { $redesTexto = '(No se detecto una interfaz IPv4 activa)' }
Write-Diagnostico 'Resultado=SERVIDOR_NO_ENCONTRADO; se solicitara IP manual.'
Show-ErrorComunicacion "No se encontro ningun equipo con el puerto TCP 8080 abierto." $redesTexto
$manual = [Microsoft.VisualBasic.Interaction]::InputBox(
    "No se encontro el servidor automaticamente en la red." + [Environment]::NewLine +
    "Escribe la IP del maestro (ejemplo: 192.168.1.42):",
    "Math Attack - Conectar", "")
$manual = $manual.Trim()
if (Test-IPValida $manual) {
    Write-Diagnostico "IP manual ingresada=$manual"
    if (Test-Puerto -ip $manual -port $PORT -timeoutMs 1800 -Registrar) {
        if (Test-ServidorWeb -ip $manual -port $PORT) {
            Write-Diagnostico "Resultado=SERVIDOR_MANUAL_OK ip=$manual"
            $manual | Out-File $historyFile -Encoding utf8 -NoNewline
            Start-MonitorConexion -ip $manual
            Start-Process "http://${manual}:$PORT/"
        } else {
            Write-Diagnostico "Resultado=TCP_OK_HTTP_FALLO ip=$manual"
            Show-ErrorComunicacion "La IP $manual existe, pero no responde como sitio web en el puerto $PORT." $redesTexto
        }
    } else {
        Write-Diagnostico "Resultado=TCP_FALLO ip=$manual"
        Show-ErrorComunicacion "La IP $manual no responde en el puerto TCP $PORT." $redesTexto
    }
} elseif ($manual) {
    Write-Diagnostico "Resultado=IP_MANUAL_INVALIDA valor=$manual"
    Show-ErrorComunicacion "La IP escrita no es valida: $manual" $redesTexto
}

} catch {
    Write-Diagnostico "ERROR_NO_CONTROLADO tipo=$($_.Exception.GetType().FullName) detalle=$($_.Exception.Message)"
    try { if ($ventana) { $ventana.Close() } } catch {}
    [Microsoft.VisualBasic.Interaction]::MsgBox(
        "No se pudo buscar el servidor de Math Attack." + [Environment]::NewLine +
        "Detalle: $($_.Exception.Message)" + [Environment]::NewLine + [Environment]::NewLine +
        "Pidele la IP al maestro y escribela en el navegador como http://IP:8080/",
        'OKOnly,Exclamation', 'Math Attack - Error')
}
