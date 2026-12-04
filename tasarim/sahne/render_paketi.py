"""Pack everything a second Windows PC needs to render the sefer clips into one zip.

    python render_paketi.py            -> _cikti/render-paketi/sefer-render-paketi.zip

On the other PC: extract, double-click RENDER.bat. Blender is fetched from blender.org if missing.
The clip list is read from klip_cek.sh, so there is a single place that defines the clips."""
import json
import os
import zipfile

SAHNE = os.path.dirname(os.path.abspath(__file__))
AHALI = os.environ.get("AHALI_BLENDER", "D:/Projelerim/Ahali/araclar/blender")
VARLIK = "D:/Ortak/varlik"
OUT = os.path.join(SAHNE, "_cikti", "render-paketi", "sefer-render-paketi.zip")

with open(os.path.join(SAHNE, "_yerel", "klipler.json"), encoding="utf-8") as f:
    TABLO = json.load(f)
MOCAP = TABLO["kok"]
TABLO["kok"] = "__MOCAP__"

PALET = os.path.join(AHALI, "..", "..", "Assets", "Ahali", "Veri", "insan-palet.json")   # insan/ reads it relatively

KLASORLER = [(os.path.join(AHALI, "insan"), "ahali/araclar/blender/insan"),
             (VARLIK + "/makehuman/makehuman/data", "veri/mh-data"),
             (VARLIK + "/makehuman-system/acik", "veri/mh-system"),
             (VARLIK + "/polyhaven/modeller", "veri/polyhaven"),
             (MOCAP, "veri/mocap")]

BAT = """@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0render.ps1" %*
pause
"""

PS1 = r"""param([string[]]$Klip, [string[]]$Vakit, [int]$Kare = 0)
# RENDER.bat                          all clips from klip_cek.sh
# RENDER.bat -Klip binis,inis -Vakit gun
# RENDER.bat -Klip binis -Vakit gun -Kare 150     one still, quick check
$ErrorActionPreference = 'Stop'
$kok = $PSScriptRoot
$sahne = Join-Path $kok 'sahne'
$cikti = Join-Path $kok 'cikti'
New-Item -ItemType Directory -Force $cikti, (Join-Path $sahne '_cikti'), (Join-Path $sahne '_yerel') | Out-Null

$surum = '5.3.0'
$blender = @("$kok\blender\blender-$surum-windows-x64\blender.exe",
             "$env:ProgramFiles\Blender Foundation\Blender 5.3\blender.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $blender) {
    $adres = 'https://download.blender.org/release/Blender5.3'
    $ad = "blender-$surum-windows-x64.zip"
    Write-Host "Blender $surum indiriliyor (yaklasik 425 MB, blender.org)..."
    curl.exe -L --fail -o "$kok\$ad" "$adres/$ad"
    if ($LASTEXITCODE) { throw 'Blender indirilemedi' }
    curl.exe -L --fail -o "$kok\blender.sha256" "$adres/blender-$surum.sha256"
    $beklenen = ((Select-String -Path "$kok\blender.sha256" -SimpleMatch $ad).Line -split '\s+')[0]
    if ((Get-FileHash "$kok\$ad" -Algorithm SHA256).Hash -ne $beklenen) { throw 'Blender dosyasinin ozeti tutmuyor' }
    Write-Host 'Aciliyor...'
    tar.exe -xf "$kok\$ad" -C (New-Item -ItemType Directory -Force "$kok\blender").FullName
    Remove-Item "$kok\$ad", "$kok\blender.sha256"
    $blender = "$kok\blender\blender-$surum-windows-x64\blender.exe"
}

$ileri = { param($p) $p.Replace('\', '/') }
$env:AHALI_BLENDER = & $ileri "$kok\ahali\araclar\blender"
$env:AHALI_MH = & $ileri "$kok\veri\mh-data"
$env:AHALI_MH_SYSTEM = & $ileri "$kok\veri\mh-system"
$env:SEFER_POLYHAVEN = & $ileri "$kok\veri\polyhaven"
$tablo = (Get-Content "$kok\klipler.sablon.json" -Raw -Encoding UTF8).Replace('__MOCAP__', (& $ileri "$kok\veri\mocap"))
[IO.File]::WriteAllText("$sahne\_yerel\klipler.json", $tablo)

# clip list, hero camera and departure settings come from klip_cek.sh
$sh = Get-Content "$sahne\klip_cek.sh" -Encoding UTF8
$env:SEFER_ORAN = ([regex]::Match(($sh -join "`n"), 'SEFER_ORAN=([\d.]+)')).Groups[1].Value
$env:SEFER_KALKIS = ([regex]::Match(($sh -join "`n"), 'SEFER_KALKIS="([^"]+)"')).Groups[1].Value
$hero = ([regex]::Match(($sh -join "`n"), '(?m)^H="([^"]+)"')).Groups[1].Value
$isler = $sh | Where-Object { $_ -match '^kulvar ' } | ForEach-Object { ($_ -replace '^kulvar ', '' -replace '\s*&\s*$', '') -split '\s+' }
if (-not $isler) { throw 'klip_cek.sh icinde klip listesi bulunamadi' }

Set-Location $sahne
$hata = 0
foreach ($is in $isler) {
    $ad, $s, $v, $kam, $n = $is -split ':'
    if ($Klip -and ($Klip -notcontains $ad)) { continue }
    if ($Vakit -and ($Vakit -notcontains $v)) { continue }
    if (-not $n) { $n = '300' }
    if ($kam -eq 'H') { $env:SEFER_KAM = $hero } else { $env:SEFER_KAM = $null }
    $dosya = if ($ad -in 'liman', 'binis') { "${ad}_guverte" } else { $ad }   # names the app loads (assets/sefer/klipler.json)
    if ($Kare) { $env:SEFER_KARELER = "$Kare"; $hedef = "$cikti\kontrol_${dosya}_$v" }
    else { $env:SEFER_KARELER = $null; $hedef = "$cikti\${dosya}_$v.mp4" }
    Write-Host ("{0}  {1} {2} ..." -f (Get-Date -Format HH:mm), $ad, $v)
    $saat = [Diagnostics.Stopwatch]::StartNew()
    $ErrorActionPreference = 'Continue'
    & $blender -b --factory-startup --python-exit-code 1 --python sefer3d.py -- klip $s $v (& $ileri $hedef) 540 $ad $n *> "$cikti\${ad}_$v.log"
    $kod = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    if ($kod) { Write-Host "  HATA, gunluk: $cikti\${ad}_$v.log"; $hata++ }
    else { Write-Host ("  tamam, {0:N0} dakika" -f $saat.Elapsed.TotalMinutes) }
}
Write-Host "Bitti. Hata: $hata. Videolar: $cikti"
exit $hata
"""

OKU = """# Sefer render paketi

1. Zip'i bir klasore ac (yolda Turkce karakter olmasa iyi olur, ornek C:\\sefer).
2. RENDER.bat dosyasina cift tikla. Blender 5.3 yoksa blender.org'dan indirilir.
3. Videolar `cikti` klasorunde. Onlari Drive'da `Gunay-Studio-Hub/_blender/render-paketi/cikti/` altina yukle.

Yalniz iki klip:   RENDER.bat -Klip binis,inis -Vakit gun
Hizli deneme:      RENDER.bat -Klip binis -Vakit gun -Kare 150   (tek kare resim)

Ekran karti gerekir (EEVEE). RTX 4070 dizustunde iki klip birlikte yaklasik 15 dakika surdu.
`veri/mocap` oyun dosyasindan alinmis animasyonlardir; paketi baskasiyla paylasma.
"""


def main():
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    adet = 0
    with zipfile.ZipFile(OUT + ".tmp", "w", zipfile.ZIP_DEFLATED, compresslevel=1) as z:
        for ad in sorted(os.listdir(SAHNE)):
            if ad.endswith((".py", ".png", ".sh")) and not ad.startswith("_") and os.path.isfile(os.path.join(SAHNE, ad)):
                z.write(os.path.join(SAHNE, ad), "sahne/" + ad)
        for kaynak, hedef in KLASORLER:
            if not os.path.isdir(kaynak):
                raise SystemExit("eksik klasor: " + kaynak)
            for kok, dizinler, dosyalar in os.walk(kaynak):
                dizinler[:] = [d for d in dizinler if d not in ("__pycache__", ".git")]
                for d in dosyalar:
                    yol = os.path.join(kok, d)
                    z.write(yol, hedef + "/" + os.path.relpath(yol, kaynak).replace(os.sep, "/"))
                    adet += 1
        z.write(PALET, "ahali/Assets/Ahali/Veri/insan-palet.json")
        z.writestr("klipler.sablon.json", json.dumps(TABLO, ensure_ascii=False, indent=1))
        z.writestr("RENDER.bat", BAT.replace("\n", "\r\n"))
        z.writestr("render.ps1", PS1.replace("\n", "\r\n"))
        z.writestr("OKU.md", OKU)
    os.replace(OUT + ".tmp", OUT)
    print(f"{OUT}\n{adet} veri dosyasi, {os.path.getsize(OUT) / 1e6:.0f} MB")


if __name__ == "__main__":
    main()
