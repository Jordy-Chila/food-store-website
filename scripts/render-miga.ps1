# Renderiza la secuencia completa con cuatro Blender a la vez y prioridad baja. Si se corta, al repetirlo sigue donde estaba.
# Uso: powershell -File scripts/render-miga.ps1 -Blender C:\ruta\blender.exe
param([string]$Blender = "$env:USERPROFILE\blender-5.2.6\blender-5.2.6-windows-x64\blender.exe", [int]$Hilos = 7)
$raiz = Split-Path $PSScriptRoot
$logs = Join-Path $raiz 'renders\logs'
New-Item -ItemType Directory -Force $logs | Out-Null

function Invoke-Tanda([string]$nombre, [string[]]$rangos, [string]$extra) {
  $procesos = foreach ($r in $rangos) {
    $a = "-b --factory-startup -P blender/render.py -- --fotogramas $r --hilos $Hilos $extra"
    $p = Start-Process $Blender $a -WorkingDirectory $raiz -PassThru -WindowStyle Hidden -RedirectStandardOutput "$logs\$nombre-$r.txt" -RedirectStandardError "$logs\$nombre-$r-error.txt"
    $p.PriorityClass = 'BelowNormal'
    $p
  }
  $procesos | Wait-Process
}

Invoke-Tanda 'galleta' @('1-125', '126-225', '226-325', '326-425') '--muestras 32'
Invoke-Tanda 'sombra' @('1-125', '126-225', '226-325', '326-425') '--sombra --muestras 32 --escala 33'
foreach ($d in 'galleta', 'sombra') { "$d`: " + (Get-ChildItem "$raiz\renders\$d" -Filter *.png).Count + ' de 425' }
