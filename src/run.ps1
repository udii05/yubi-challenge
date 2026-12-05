$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$image = if ($env:PRAMAAN_IMAGE) { $env:PRAMAAN_IMAGE } else { "pramaan-2.0" }
$image = "$image-demo"

Write-Host "Pramaan 2.0 - building the lightweight demo target from $root"
docker build --target demo -t $image $root
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "Pramaan 2.0 - running the one-command proof"
docker run --rm $image
exit $LASTEXITCODE
