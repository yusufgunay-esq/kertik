#!/bin/bash
# Kertik sefer: seamless 300-frame loops, a visible departure and the return. Two lanes.
# usage: klip_cek.sh [out_dir]; entries are ad:sahne:vakit[:H hero camera][:frames]
cd "$(dirname "$0")"
B="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"
O=${1:-_cikti/yeni}; mkdir -p $O
export SEFER_ORAN=2.1667
H="-15.5,-8.3,4.6,0.0,0.4,3.9,28"
kulvar() {
  for is_ in "$@"; do
    IFS=: read ad sahne vakit kam kare <<< "$is_"
    if [ "$kam" = "H" ]; then export SEFER_KAM="$H"; else unset SEFER_KAM; fi
    export SEFER_KALKIS="0.7,1.0,62,0.0,0.08,0.9"
    t0=$(date +%s)
    "$B" -b --factory-startup --python sefer3d.py -- klip $sahne $vakit $O/${ad}_${vakit}.mp4 540 $ad ${kare:-300} > $O/${ad}_${vakit}.log 2>&1
    echo "$ad $vakit $(( $(date +%s) - t0 )) sn" >> $O/sure.txt
  done
}
# liman-gunu: liman is the idle loop (Latif aboard), binis/inis the walk between quay and boat; donus (150
# frames) backs into the berth: same sahne as liman. mola: lying still, Yusuf fishes, Latif sketches.
kulvar liman:kalkis:gun binis:kalkis:gun::300 inis:kalkis:gun::300 kalkis:kalkis:gun donus:kalkis:gun::150 mola:seyir:gun:H &
kulvar liman:kalkis:aksam binis:kalkis:aksam::300 inis:kalkis:aksam::300 kalkis:kalkis:aksam donus:kalkis:aksam::150 mola:seyir:aksam:H &
wait
echo BITTI >> $O/sure.txt
