#!/bin/bash
# Renders species plates (bash plaka_hepsi.sh cipura levrek ...): passes in Blender, then the ink + watercolour finish.
cd "$(dirname "$0")"; mkdir -p _cikti/plaka
B="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"
O=_cikti/plaka
for t in "$@"; do
  "$B" -b --factory-startup --python balik_plaka.py -- $t $O/$t 1200 > $O/$t.log 2>&1 || echo "HATA $t"
  python plaka_son.py $t $O/$t $O/${t}_son.png 384 >> $O/$t.log 2>&1 || echo "HATA_SON $t"
  echo "bitti $t"
done
