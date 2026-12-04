# Exports finished av defteri plates (_cikti/plaka/<kod>_son.png) to the app as WebP with alpha.
#   python plaka_webp.py <plate_dir> <assets/balik>
import os, sys
from PIL import Image

kaynak, hedef = sys.argv[1], sys.argv[2]
os.makedirs(hedef, exist_ok=True)
toplam = 0
for ad in sorted(os.listdir(kaynak)):
    if not ad.endswith("_son.png"):
        continue
    kod = ad[:-len("_son.png")]
    im = Image.open(os.path.join(kaynak, ad)).convert("RGBA")
    yol = os.path.join(hedef, kod + ".webp")
    im.save(yol, "WEBP", quality=84, method=6, alpha_quality=90)
    boy = os.path.getsize(yol); toplam += boy
    print(f"{kod:18s} {im.size[0]}x{im.size[1]} {boy // 1024} KB")
print(f"toplam {toplam // 1024} KB")
