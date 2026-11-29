"""Kalıp EXR'ını uygulamadaki gibi renklendirip PNG önizleme üretir.

blender -b --factory-startup --python onizle.py -- <exr> <cikti.png> [palet] [olcek]
Palet: gunduz | aksam | gece   (yalnız göz kararı içindir; asıl renk WebGL'de)
"""
import sys
import json
import numpy as np
import OpenImageIO as oiio

PALETLER = {
    "gunduz": dict(kagit="#F1EADB", gok="#BFD0D6", su="#E4E3DA", p1=("#BCC7C8", "#93A6AC", "#5F7983"),
                   p2="#1E2A33", p3="#5E7C8A", p4=("#9A6A4C", "#3A3F44"), gunes="#C8452F", gy=(0.66, 0.24)),
    "aksam": dict(kagit="#F0E3CF", gok="#E7B8A0", su="#E9D6C2", p1=("#C9AEA6", "#9C8590", "#5F5A6E"),
                  p2="#1F1F2B", p3="#6E6278", p4=("#8E5A43", "#E3A94F"), gunes="#C8452F", gy=(0.62, 0.40)),
    "gece": dict(kagit="#1A2230", gok="#0F1622", su="#1C2533", p1=("#2C3A4C", "#3B4C60", "#4E627A"),
                 p2="#080B10", p3="#55708A", p4=("#2A2C33", "#E7B45A"), gunes="#E9E1CC", gy=(0.30, 0.20)),
}


def hx(c):
    c = c.lstrip("#")
    return np.array([int(c[i:i + 2], 16) / 255.0 for i in (0, 2, 4)], dtype=np.float32)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def oku(yol):
    inp = oiio.ImageInput.open(yol)
    spec = inp.spec()
    adlar = list(spec.channelnames)
    px = inp.read_image(oiio.FLOAT)
    inp.close()
    px = np.asarray(px).reshape(spec.height, spec.width, spec.nchannels)
    kanal = {}
    if adlar[:4] == ["R", "G", "B", "A"]:
        for i, k in enumerate(("p1", "p2", "p3", "p4")):
            kanal[k] = px[:, :, i]
        return kanal, adlar
    for k in ("p1", "p2", "p3", "p4"):
        i = next((j for j, a in enumerate(adlar) if a.endswith(f"Combined_{k}.R")), None)
        kanal[k] = px[:, :, i] if i is not None else np.zeros(px.shape[:2], np.float32)
    return kanal, adlar


def buyut(a, k):
    h, w = a.shape
    ys = (np.arange(h * k) + 0.5) / k - 0.5
    xs = (np.arange(w * k) + 0.5) / k - 0.5
    y0 = np.clip(np.floor(ys).astype(int), 0, h - 1); y1 = np.clip(y0 + 1, 0, h - 1)
    x0 = np.clip(np.floor(xs).astype(int), 0, w - 1); x1 = np.clip(x0 + 1, 0, w - 1)
    fy = np.clip(ys - np.floor(ys), 0, 1)[:, None]; fx = np.clip(xs - np.floor(xs), 0, 1)[None, :]
    a00 = a[y0][:, x0]; a01 = a[y0][:, x1]; a10 = a[y1][:, x0]; a11 = a[y1][:, x1]
    return (a00 * (1 - fx) + a01 * fx) * (1 - fy) + (a10 * (1 - fx) + a11 * fx) * fy


def boya(kanal, palet, olcek=2, ufuk=0.53):
    P = PALETLER[palet]
    k = {a: buyut(np.clip(v, 0, 1.2), olcek) for a, v in kanal.items()}
    H, W = k["p1"].shape
    yy = (np.arange(H) / H)[:, None] * np.ones((1, W))
    xx = np.ones((H, 1)) * (np.arange(W) / W)[None, :]
    kagit, gok, sucol = hx(P["kagit"]), hx(P["gok"]), hx(P["su"])
    # bokashi gök: üstte koyu bant, ufka doğru kâğıda açılır
    g = ss(0.0, ufuk * 0.95, yy)
    img = gok[None, None, :] * (1 - g[..., None]) + kagit[None, None, :] * g[..., None]
    alt = yy > ufuk
    d = np.clip((yy - ufuk) / (1 - ufuk), 0, 1)
    su = kagit * 0.5 + sucol * 0.5
    sug = su[None, None, :] * (1 - d[..., None] * 0.6) + gok[None, None, :] * (d[..., None] * 0.6)
    img = np.where(alt[..., None], sug, img)

    def ust(img, renk, alfa, yansima_acik=0.22):
        renk = np.broadcast_to(renk, img.shape) if renk.ndim == 1 else renk
        r = np.where(alt[..., None], renk * (1 - yansima_acik) + img * yansima_acik, renk)
        return img * (1 - alfa[..., None]) + r * alfa[..., None]

    # güneş / ay (prosedürel; uygulamada gerçek saate göre yürür)
    gx, gy = P["gy"]
    rr = 0.07
    asp = W / H
    dg = np.sqrt(((xx - gx) * asp) ** 2 + (yy - gy) ** 2 * 1.0) / (rr * asp) if False else \
        np.sqrt(((xx - gx)) ** 2 + ((yy - gy) / asp) ** 2) / rr
    gunes = hx(P["gunes"])
    img = ust(img, gunes, ss(1.02, 0.98, dg), 0)
    # yansıması: kırık yatay çizgiler; durgunlukla birleşir
    ry = 2 * ufuk - gy
    p3 = k["p3"]
    sutun = ss(1.0, 0.7, np.abs(xx - gx) / rr) * ss(0.0, 0.02, yy - ufuk) * ss(rr * 4.2, rr * 0.5, np.abs(yy - ry) / asp)
    kesik = 0.5 + 0.5 * np.sin(yy * H * 0.9)
    img = ust(img, gunes, np.clip(sutun * (0.55 + 0.45 * kesik) * (1 - ss(0.2, 0.5, p3)), 0, 1) * 0.8, 0.15)

    v = k["p1"]
    kapsama = ss(0.10, 0.20, v)
    t1, t2, t3 = (hx(c) for c in P["p1"])
    ton = np.where((v < 0.5)[..., None], t1, np.where((v < 0.83)[..., None], t2, t3))
    img = ust(img, ton, kapsama)
    v4 = k["p4"]
    t4a, t4b = (hx(c) for c in P["p4"])
    ton4 = np.where((v4 < 0.75)[..., None], t4a, t4b)
    img = ust(img, ton4, ss(0.18, 0.32, v4))
    img = ust(img, hx(P["p2"]), ss(0.35, 0.6, k["p2"]))
    img = ust(img, hx(P["p3"]), ss(0.25, 0.55, k["p3"]) * 0.9, 0)

    # kâğıt lifi
    rng = np.random.default_rng(3)
    lif = rng.normal(0, 0.018, (H, W)).astype(np.float32)
    img = np.clip(img + lif[..., None], 0, 1)
    return img


def yaz(img, yol):
    H, W, _ = img.shape
    out = oiio.ImageOutput.create(yol)
    out.open(yol, oiio.ImageSpec(W, H, 3, oiio.UINT8))
    out.write_image((np.clip(img, 0, 1) ** (1 / 1.0) * 255 + 0.5).astype(np.uint8))
    out.close()


if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1:]
    kanal, adlar = oku(a[0])
    print("KANALLAR", [x for x in adlar if "Combined" in x][:20])
    for kk, vv in kanal.items():
        print("ARALIK", kk, float(vv.min()), float(vv.max()), float(vv.mean()))
    palet = a[2] if len(a) > 2 else "gunduz"
    olcek = int(a[3]) if len(a) > 3 else 2
    yaz(boya(kanal, palet, olcek), a[1])
    print("ONIZLE_OK", a[1])
