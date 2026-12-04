#!/bin/bash
cd "$(dirname "$0")"; mkdir -p _cikti/plaka
O=_cikti/plaka
m() { python plaka_son.py $2 $O/$2 $O/${1}_son.png 384 --masal $3 "$4" "$5" | tail -1; }
m kagit_kefal kefal kat "#E8E3D6" "#9A9384"
m kalem_zargana zargana kalem "#7E9AA2" "#2F3B42"
m murekkep_lufer lufer murekkep "#2A3036" "#B9C3C8"
m yakamoz_istavrit istavrit yakamoz "#5E7F96" "#DCE8EE"
m kertik_levrek levrek kertik "#6F8C8A" "#E4ECE6"
m saat_cipura cipura halka "#B3A47E" "#F1E7C8"
m sabir_orfoz orfoz sabir "#7A624E" "#D9C2A0"
m fener_katibi fener fener "#44566A" "#F0E2A8"
