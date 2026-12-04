# Finishes an av defteri plate from the balik_plaka.py passes: a loose watercolour wash on paper,
# then the naturalist's pen work on top (outline, scales, gill cover, lateral line, fin rays).
#   python plaka_son.py <tur> <pass_prefix> <out.png> [width]
import json, math, os, sys
import cv2
import numpy as np

TUR, ON, CIKTI = sys.argv[1], sys.argv[2], sys.argv[3]
GEN_CIK = int(sys.argv[4]) if len(sys.argv) > 4 else 640
# Masal variants reuse their parent's passes: --masal <ozellik> <renk> <vurgu>
MASAL = None
if "--masal" in sys.argv:
    i_ = sys.argv.index("--masal")
    MASAL = dict(oz=sys.argv[i_ + 1], renk=sys.argv[i_ + 2], vurgu=sys.argv[i_ + 3])
KAGIT = np.array([0.953, 0.925, 0.866])          # notebook paper (#F3ECDD)
MUREKKEP = np.array([0.21, 0.165, 0.14])         # warm sepia ink (#36 2A 24)
TOHUM = sum(map(ord, TUR))
rng = np.random.default_rng(TOHUM)

# per-species pen notes: scale columns along the body (0 = no scales drawn), lateral line height
# (h, 0 belly .. 1 back) and how strong the scale work is; the gill cover comes from baliklar.TURLER
YAZ = dict(
    cipura=(38, .70, .8), levrek=(44, .66, .8), barbun=(30, .62, .9), uskumru=(0, .62, 0), palamut=(0, .64, 0),
    sardalya=(26, .64, 1.0), orfoz=(46, .68, .5), mercan=(36, .66, .8), lufer=(42, .64, .7), muren=(0, 0, 0),
    kilic=(0, .62, 0), kirlangic=(34, .66, .7), vatoz=(0, 0, 0),
    kefal=(40, .6, .8), izmarit=(34, .68, .6), istavrit=(0, .52, 0), isparoz=(32, .7, .8), kupez=(40, .66, .7),
    mirmir=(40, .68, .7), zargana=(0, .3, 0), sinarit=(40, .7, .7), karagoz=(34, .7, .8), iskorpit=(0, .66, 0),
    fener=(0, 0, 0), aybaligi=(0, 0, 0), akya=(0, .6, 0), lahos=(50, .68, .45),
)
CIZGI_TUR = dict(istavrit="kalkan", akya="dalga")      # lateral line: pores, scutes, or a wave
NU, LAT_H, PUL_G = YAZ.get(TUR, (36, .66, .7))


def oku(ek, derin=False):
    im = cv2.imread(f"{ON}_{ek}.png", cv2.IMREAD_UNCHANGED)
    if im is None:
        sys.exit(f"eksik: {ON}_{ek}.png")
    im = im.astype(np.float32) / (65535.0 if im.dtype == np.uint16 else 255.0)
    rgb, a = im[..., 2::-1], im[..., 3]
    return rgb, a


def lin(x):
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)


def ss(x, a, b):
    t = np.clip((x - a) / (b - a + 1e-9), 0, 1)
    return t * t * (3 - 2 * t)


def gurultu(h, w, olcek, oktav=3):
    n = np.zeros((h, w), np.float32); g = 1.0; top = 0.0
    for i in range(oktav):
        s = max(1, int(olcek / (2 ** i)))
        r = rng.random((h // s + 2, w // s + 2)).astype(np.float32)
        n += g * cv2.resize(r, (w, h), interpolation=cv2.INTER_CUBIC)[:h, :w]
        top += g; g *= 0.5
    n /= top
    return (n - n.min()) / (n.max() - n.min() + 1e-9)


renk, A = oku("renk")


def hexr(h):
    h = h.lstrip("#"); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


if MASAL:                                            # recolour by value: the parent's form, the tale's palette
    l_ = renk @ np.array([0.3, 0.59, 0.11], np.float32)
    l_ = (l_ - l_[A > 0.5].min()) / max(1e-3, (l_[A > 0.5].max() - l_[A > 0.5].min()))
    k0, k1 = hexr(MASAL["renk"]) * 0.42, hexr(MASAL["renk"])
    k2 = 0.6 * hexr(MASAL["vurgu"]) + 0.4 * KAGIT
    t1 = np.clip(l_ / 0.55, 0, 1)[..., None]; t2 = np.clip((l_ - 0.55) / 0.45, 0, 1)[..., None]
    renk = np.where((l_ < 0.55)[..., None], k0 * (1 - t1) + k1 * t1, k1 * (1 - t2) + k2 * t2).astype(np.float32)
cz_rgb, cz_a = oku("cizgi")
uvr, uva = oku("uv")
boyr, _ = oku("boy")
uvr, boyr = lin(uvr), lin(boyr)
H, W = A.shape
U, V, PAR = uvr[..., 0], uvr[..., 1], uvr[..., 2]
Z = boyr[..., 0] * 2 - 1
govde = (uva > 0.5) & (PAR > 0.85)
yuzgec = (uva > 0.5) & (np.abs(PAR - 0.6) < 0.1)
goz = (uva > 0.5) & (np.abs(PAR - 0.3) < 0.1)

# pixels per body unit, from how u runs across the image
ys, xs = np.nonzero(govde)
px_u = abs(np.polyfit(U[ys, xs], xs, 1)[0]) if len(xs) > 100 else W * 0.6

# ---------------------------------------------------------------- wash
Ab = cv2.GaussianBlur(A, (0, 0), 6) + 1e-4
dolgu = cv2.GaussianBlur(renk * A[..., None], (0, 0), 6) / Ab[..., None]
col = renk * A[..., None] + dolgu * (1 - A[..., None])
for _ in range(2):                                # flatten into washes, keep the big shapes
    col = cv2.bilateralFilter(col, 9, 0.09, 5)
lum = col @ np.array([0.3, 0.59, 0.11], np.float32)
yog = 1.0 - col                                   # pigment density against white
yog *= 0.9                                       # watercolour is lighter than paint
akis = gurultu(H, W, 70) - 0.5                    # uneven flow across the wash
yog *= (1.0 + 0.32 * akis[..., None])
tane = gurultu(H, W, 3, 2) - 0.5                  # granulation: pigment settles in the paper grain
yog *= (1.0 + 0.55 * tane[..., None] * (0.4 + 0.6 * (1 - lum[..., None])))
# the wash does not sit exactly in the line: it creeps out a little here, stops short there
ic = (A > 0.5).astype(np.uint8)
d_ic = cv2.distanceTransform(ic, cv2.DIST_L2, 5)
d_dis = cv2.distanceTransform(1 - ic, cv2.DIST_L2, 5)
isaret = d_ic - d_dis
sinir = 2.2 * (gurultu(H, W, 40) - 0.5) * 2 - 0.6
yikama = ss(isaret - sinir, -0.8, 0.8)
yikama_sinir = cv2.dilate(yikama, np.ones((3, 3), np.uint8))
# pigment pools at the wet edge of every wash and of every colour change
d_kenar = cv2.distanceTransform((yikama > 0.5).astype(np.uint8), cv2.DIST_L2, 5)
havuz = np.exp(-d_kenar / 3.0) * (yikama > 0.5)
fark = np.abs(col - cv2.GaussianBlur(col, (0, 0), 4)).sum(-1)
yog *= (1.0 + 0.45 * havuz[..., None] + 1.6 * np.clip(fark, 0, 0.25)[..., None])
# paint on paper, hue kept: the flattened colour multiplied into the paper by the local density
agirlik = np.clip(yog.mean(-1, keepdims=True) / np.maximum((1 - col).mean(-1, keepdims=True), 1e-3), 0, 1.4)
yik = KAGIT[None, None] * (1 - agirlik) + col * KAGIT[None, None] * agirlik / np.maximum(KAGIT.max(), 1)
yik = np.clip(yik, 0, 1)
# silver flanks are never one grey: a faint warm and cool play of light along the side
if govde.any():
    yan = ss(V, 0.22, 0.4) * (1 - ss(V, 0.62, 0.78)) * govde
    oyun = (gurultu(H, W, 120) - 0.5) * 2
    sicak = np.array([1.05, 0.99, 0.92]); serin = np.array([0.95, 0.99, 1.05])
    t_ = (0.5 + 0.5 * oyun)[..., None]
    yik = yik * (1 - 0.55 * yan[..., None]) + yik * (sicak * t_ + serin * (1 - t_)) * 0.55 * yan[..., None]

# ---------------------------------------------------------------- pen work
murekkep = np.zeros((H, W), np.float32)
cizgi = cz_a * (1.0 - (cz_rgb @ np.array([0.3, 0.59, 0.11], np.float32)))
murekkep = np.maximum(murekkep, cizgi * 0.95)

kirik = ss(gurultu(H, W, 14, 2), 0.28, 0.5)        # a pen line skips now and then
lum0 = renk @ np.array([0.3, 0.59, 0.11], np.float32)

sol = None
if os.path.exists(f"{ON}_bilgi.json"):
    sol = json.load(open(f"{ON}_bilgi.json", encoding="utf-8")).get("solungac")
bas_u = (sol[0] - 0.02) if sol else 0.82

# scales: imbricated rows in (u, h), the free edge towards the tail; anterior scales lie on top
if NU and govde.any():
    gx, gy = np.nonzero(govde)[1], np.nonzero(govde)[0]
    yuk = (gy.max() - gy.min()) / max(1, (gx.max() - gx.min()))
    NH = max(6.0, NU * yuk * 1.9)
    Y = V * NH; X = U * NU + 0.32 * Y          # rows run obliquely, as on a real flank
    en_iyi = np.full((H, W), -1e9, np.float32); mesafe = np.full((H, W), 9.0, np.float32)
    r = 0.80
    i0 = np.floor(X)
    for di in (-1, 0, 1, 2):
        ci = i0 + di
        kay = 0.5 * (np.mod(ci, 2))
        j0 = np.floor(Y - kay)
        for dj in (-1, 0, 1):
            cj = j0 + dj + kay
            d = np.sqrt((X - ci) ** 2 + (Y - cj) ** 2)
            ust = (d < r) & (ci > en_iyi)
            en_iyi = np.where(ust, ci, en_iyi)
            mesafe = np.where(ust, d, mesafe)
    alan = ss(U, 0.04, 0.1) * ss(bas_u - U, 0.0, 0.05) * ss(V, 0.2, 0.36) * ss(0.98 - V, 0.0, 0.07) * govde
    t = mesafe / r
    # each scale: a light centre and a shaded rim under the next one's edge
    pul_golge = (0.10 * ss(t, 0.55, 0.97) - 0.05 * (1 - ss(t, 0.0, 0.5))) * alan * PUL_G
    yik_carp = 1.0 - pul_golge
    w = 0.06
    arc = ss(w - np.abs(mesafe - r), 0, w * 0.85)
    golge = (0.18 + 0.82 * ss(1 - lum0, 0.15, 0.55)) * (0.35 + 0.65 * ss(gurultu(H, W, 90), 0.3, 0.7))
    pul = arc * alan * golge * kirik * PUL_G * 0.42
    murekkep = np.maximum(murekkep, pul)
else:
    yik_carp = 1.0

# lateral line: a row of short pores along the flank
if LAT_H and govde.any():
    tip = CIZGI_TUR.get(TUR, "gozenek")
    hl = LAT_H + 0.05 * np.sin(np.pi * np.clip(U, 0, 1))
    wv = 1.3 / max(H * 0.25, 1)
    if tip == "dalga":
        hl = LAT_H + 0.07 * np.sin(np.clip(U, 0, 1) * 2 * np.pi * 1.6)
        cizik = ss(wv * 1.3 - np.abs(V - hl), 0, wv)
    elif tip == "kalkan":                      # bony scutes: a row of small plates, each with its keel
        hl = LAT_H + 0.1 * ss(U, 0.45, 0.62)
        on_ = np.mod(U * 70, 1.0)
        cizik = ss(wv * 4.5 - np.abs(V - hl), 0, wv) * ((on_ < 0.12) | (on_ > 0.92))
        cizik = np.maximum(cizik, ss(wv * 0.9 - np.abs(V - hl), 0, wv * 0.6) * 0.8)
    else:
        cizik = ss(wv * 1.6 - np.abs(V - hl), 0, wv) * (np.mod(U * 95, 1.0) < 0.6)
    cizik *= ss(U, 0.04, 0.08) * ss(bas_u - U, 0.0, 0.03)
    murekkep = np.maximum(murekkep, cizik * govde * 0.42)

# gill cover: the opercular arc in pen, a fainter preopercle inside it
if sol and govde.any():
    cu, czz, r_ = sol
    du = U - (cu + r_ * 0.6); dz = Z - czz
    rr = np.sqrt(du * du + dz * dz * 0.55)
    w = 1.6 / px_u
    on = (U < cu + r_ * 0.45) * (1 - ss(V, 0.66, 0.76))
    murekkep = np.maximum(murekkep, ss(w - np.abs(rr - r_), 0, w * 0.7) * on * govde * 0.9)
    murekkep = np.maximum(murekkep, ss(w * 0.8 - np.abs(rr - r_ * 0.8), 0, w * 0.6) * on * govde * 0.45 * kirik)

# fin rays from the fin's own coordinates, fading towards the soft edge
if yuzgec.any():
    isin = np.sin(U * 64.0)
    murekkep = np.maximum(murekkep, ss(isin, 0.94, 0.995) * (1 - 0.7 * ss(V, 0.2, 1.0)) * yuzgec * (0.75 if TUR == "kirlangic" else 0.5))

# eye: repainted as a drawn eye (gold-grey iris, lid shadow, small catch light, bony orbit)
goz_boya = None
if goz.any():
    n, et, ist, mer = cv2.connectedComponentsWithStats(goz.astype(np.uint8))
    en = 1 + int(np.argmax(ist[1:, cv2.CC_STAT_AREA]))
    gm = et == en
    gy_, gx_ = mer[en][1], mer[en][0]
    gr = math.sqrt(gm.sum() / math.pi)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    dx, dy = (xx - gx_) / gr, (yy - gy_) / gr
    rho = np.sqrt(dx * dx + dy * dy)
    halka_m = gm & (rho > 0.6) & (rho < 0.85)
    iris = renk[halka_m].mean(0) if halka_m.any() else np.array([0.75, 0.62, 0.3])
    iris = 0.75 * iris + 0.25 * iris.mean()
    g = np.zeros((H, W, 3), np.float32) + iris
    g *= (0.80 + 0.25 * ss(dy, -0.9, 0.4))[..., None]                 # lid shadow at the top
    g *= (1 - 0.25 * ss(rho, 0.7, 1.0))[..., None]                    # darker rim
    pup = ss(0.47 - np.sqrt((dx - 0.06) ** 2 + dy ** 2), -0.03, 0.03)
    g = g * (1 - pup[..., None]) + np.array([0.09, 0.075, 0.07]) * pup[..., None]
    isik = ss(0.12 - np.sqrt((dx - 0.22) ** 2 + (dy + 0.24) ** 2), -0.03, 0.03)
    g = g * (1 - 0.9 * isik[..., None]) + KAGIT * 0.9 * isik[..., None]
    goz_boya = (cv2.GaussianBlur(gm.astype(np.float32), (0, 0), 0.7), g)
    halka = ss(0.09 - np.abs(rho - 1.0), 0, 0.07)
    murekkep = np.maximum(murekkep, halka * 0.85)
    yorunge = ss(0.06 - np.abs(rho - 1.38), 0, 0.05) * (dx < 0.6) * kirik * govde
    murekkep = np.maximum(murekkep, yorunge * 0.35)

yem = None
agiz_boya = None
if TUR == "fener" and govde.any():
    sec = govde & (U > 0.86) & (U < 0.9)
    yy_, xx_ = np.nonzero(sec)
    if len(yy_):
        i_ = int(np.argmin(yy_)); x0_, y0_ = float(xx_[i_]), float(yy_[i_])
        L_ = px_u
        p0 = np.array([x0_, y0_]); p1 = p0 + np.array([0.1, -0.16]) * L_; p2 = p0 + np.array([0.24, -0.06]) * L_
        tuv = np.zeros((H, W), np.uint8)
        nok = [((1 - t) ** 2 * p0 + 2 * (1 - t) * t * p1 + t * t * p2) for t in np.linspace(0, 1, 40)]
        cv2.polylines(tuv, [np.int32(nok)], False, 255, max(2, int(L_ * 0.006)), cv2.LINE_AA)
        murekkep = np.maximum(murekkep, tuv / 255.0 * 0.95)
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        rb = L_ * 0.03
        db = np.sqrt((xx - p2[0]) ** 2 + (yy - p2[1]) ** 2)
        yem = ss(rb - db, -1.0, 1.0)
        murekkep = np.maximum(murekkep, ss(1.6 - np.abs(db - rb), 0, 1.2) * 0.9)
    # the gape: a dark open mouth under the snout, lower jaw thrust forward, needle teeth in pen
    yb, xb = np.nonzero(govde)
    xs_ = xb.max(); ys_ = int(np.median(yb[xb > xs_ - 3]))
    L_ = px_u
    ust = [(xs_, ys_), (xs_ - 0.1 * L_, ys_ + 0.015 * L_), (xs_ - 0.19 * L_, ys_ + 0.05 * L_)]
    alt = [(xs_ - 0.19 * L_, ys_ + 0.05 * L_), (xs_ - 0.1 * L_, ys_ + 0.11 * L_), (xs_ + 0.015 * L_, ys_ + 0.085 * L_)]
    ag = np.zeros((H, W), np.uint8)
    cv2.fillPoly(ag, [np.int32(ust + alt)], 255, cv2.LINE_AA)
    agz = cv2.GaussianBlur(ag.astype(np.float32) / 255, (0, 0), 0.8)
    agiz_boya = agz
    ciz = np.zeros((H, W), np.uint8)
    cv2.polylines(ciz, [np.int32(ust + alt + [ust[0]])], False, 255, max(2, int(L_ * 0.005)), cv2.LINE_AA)
    disler = np.zeros((H, W), np.uint8)
    for k_ in range(7):                         # teeth hang from both jaws
        t = 0.1 + k_ * 0.12
        for (a_, b_), yon in (((ust[0], ust[2]), 1), ((alt[2], alt[0]), -1)):
            px_ = a_[0] + (b_[0] - a_[0]) * t; py_ = a_[1] + (b_[1] - a_[1]) * t
            uz_ = L_ * (0.028 if k_ % 2 == 0 else 0.018)
            tri = np.int32([(px_ - L_ * 0.006, py_), (px_ + L_ * 0.006, py_), (px_ + L_ * 0.002, py_ + yon * uz_)])
            cv2.fillPoly(disler, [tri], 255, cv2.LINE_AA)
    dis = disler.astype(np.float32) / 255
    murekkep = np.maximum(murekkep, ciz / 255.0 * 0.95)
    agiz_boya = (agz, dis)
# ---------------------------------------------------------------- tale marks (Masal)
ekboya = []                                       # (mask, colour) washes laid over the body
if MASAL and govde.any():
    oz = MASAL["oz"]; L_ = px_u
    yb, xb = np.nonzero(govde)
    bx0, bx1, by0, by1 = xb.min(), xb.max(), yb.min(), yb.max()
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    tum = (A > 0.5)

    def cizgi_ciz(noktalar, kal, guc=0.9, kapali=False):
        global murekkep
        t = np.zeros((H, W), np.uint8)
        cv2.polylines(t, [np.int32(noktalar)], kapali, 255, max(1, int(kal)), cv2.LINE_AA)
        murekkep = np.maximum(murekkep, t / 255.0 * guc)

    if oz == "kat":                               # folded paper: crease lines and faceted light
        kat = [((bx0 + 0.3 * (bx1 - bx0), by0 - 5), (bx0 + 0.42 * (bx1 - bx0), by1 + 5)),
               ((bx0 + 0.62 * (bx1 - bx0), by0 - 5), (bx0 + 0.55 * (bx1 - bx0), by1 + 5)),
               ((bx0 - 5, (by0 + by1) / 2 + 4), (bx1 + 5, (by0 + by1) / 2 - 6))]
        yuz = np.zeros((H, W), np.float32)
        for (x0_, y0_), (x1_, y1_) in kat:
            tar = ((xx - x0_) * (y1_ - y0_) - (yy - y0_) * (x1_ - x0_)) > 0
            yuz += tar
            cizgi_ciz([(x0_, y0_), (x1_, y1_)], L_ * 0.003, 0.35)
        ekboya.append((tum * (np.mod(yuz, 2) > 0) * 0.16, np.array([0.55, 0.52, 0.46])))
        murekkep *= (tum | (murekkep > 0.5)) * 1.0
    elif oz == "kalem":                           # the beak is a sharpened pencil
        uc = tum & (xx > bx1 + 2)
        if uc.any():
            ux1 = np.nonzero(uc)[1].max()
            agac = uc & (xx < bx1 + (ux1 - bx1) * 0.72)
            grafit = uc & ~agac
            ekboya.append((agac.astype(np.float32), np.array([0.88, 0.76, 0.56])))
            ekboya.append((grafit.astype(np.float32), np.array([0.24, 0.25, 0.27])))
            for k_ in range(9):                  # shaving cuts on the wood
                x_ = bx1 + (ux1 - bx1) * (0.08 + 0.07 * k_)
                cizgi_ciz([(x_, (by0 + by1) / 2 - L_ * 0.01), (x_ + L_ * 0.02, (by0 + by1) / 2)], L_ * 0.002, 0.3)
        tara = (np.mod(xx + yy * 0.8, L_ * 0.018) < L_ * 0.004) * govde * kirik   # graphite hatching
        murekkep = np.maximum(murekkep, tara * 0.22 * (0.4 + 0.6 * ss(1 - lum0, 0.2, 0.7)))
    elif oz == "murekkep":                        # an ink fish: wet ink runs from its back down over the pale belly
        akan = np.zeros((H, W), np.float32)
        for fx, uz in ((0.3, 0.55), (0.41, 0.8), (0.5, 0.45), (0.6, 0.7), (0.69, 0.5)):
            x_ = int(bx0 + (bx1 - bx0) * fx)
            kol = np.nonzero(govde[:, x_])[0]
            if not len(kol):
                continue
            ust_, alt_ = kol.min(), kol.max()
            y0_ = ust_ + (alt_ - ust_) * 0.35; y1_ = y0_ + (alt_ - y0_) * uz
            g0, g1 = L_ * 0.011, L_ * 0.005
            dam = np.zeros((H, W), np.uint8)
            cv2.fillPoly(dam, [np.int32([(x_ - g0, y0_), (x_ + g0, y0_), (x_ + g1, y1_), (x_ - g1, y1_)])], 255, cv2.LINE_AA)
            cv2.circle(dam, (x_, int(y1_)), int(L_ * 0.008), 255, -1, cv2.LINE_AA)
            akan = np.maximum(akan, cv2.GaussianBlur(dam, (0, 0), 1.0) / 255.0)
        ekboya.append((akan * govde * 0.85, hexr(MASAL["renk"]) * 0.8))
    elif oz == "yakamoz":                         # sea sparkle: pale specks on the back, no halo
        n_ = 160
        px_ = rng.integers(bx0, bx1, n_); py_ = rng.integers(by0, by1, n_)
        tane_ = np.zeros((H, W), np.uint8)
        for x_, y_ in zip(px_, py_):
            if govde[y_, x_] and V[y_, x_] > 0.35:
                cv2.circle(tane_, (int(x_), int(y_)), max(1, int(L_ * (0.003 + 0.004 * rng.random()))), 255, -1, cv2.LINE_AA)
        ekboya.append((tane_ / 255.0, hexr(MASAL["vurgu"]) * 0.9 + 0.1))
    elif oz == "kertik":                          # five tally notches cut along the flank
        cx_, cy_ = bx0 + (bx1 - bx0) * 0.45, by0 + (by1 - by0) * 0.42
        for k_ in range(4):
            x_ = cx_ + k_ * L_ * 0.03
            cizgi_ciz([(x_, cy_ - L_ * 0.04), (x_ - L_ * 0.006, cy_ + L_ * 0.04)], L_ * 0.006, 0.85)
        cizgi_ciz([(cx_ - L_ * 0.02, cy_ + L_ * 0.03), (cx_ + L_ * 0.11, cy_ - L_ * 0.03)], L_ * 0.006, 0.85)
    elif oz == "halka":                           # three scales carry a clock face each
        for k_, (fx, fy) in enumerate(((0.3, 0.42), (0.42, 0.6), (0.53, 0.38))):
            cx_, cy_ = bx0 + (bx1 - bx0) * fx, by0 + (by1 - by0) * fy
            r_ = L_ * 0.028
            ekboya.append((((xx - cx_) ** 2 + (yy - cy_) ** 2 < r_ * r_) * 0.5, np.array([0.96, 0.92, 0.80])))
            cizgi_ciz(cv2.ellipse2Poly((int(cx_), int(cy_)), (int(r_), int(r_)), 0, 0, 360, 10), L_ * 0.003, 0.8, True)
            for t_ in range(12):
                a_ = t_ * math.pi / 6
                cizgi_ciz([(cx_ + 0.78 * r_ * math.cos(a_), cy_ + 0.78 * r_ * math.sin(a_)),
                           (cx_ + 0.92 * r_ * math.cos(a_), cy_ + 0.92 * r_ * math.sin(a_))], L_ * 0.002, 0.7)
            a1, a2 = -math.pi / 2 + k_ * 1.3, 0.4 + k_ * 0.9
            cizgi_ciz([(cx_, cy_), (cx_ + 0.5 * r_ * math.cos(a1), cy_ + 0.5 * r_ * math.sin(a1))], L_ * 0.003, 0.85)
            cizgi_ciz([(cx_, cy_), (cx_ + 0.75 * r_ * math.cos(a2), cy_ + 0.75 * r_ * math.sin(a2))], L_ * 0.002, 0.85)
    elif oz == "sabir":                           # years of stillness: barnacles on the back
        for k_ in range(14):
            x_ = int(bx0 + (bx1 - bx0) * (0.3 + 0.45 * rng.random()))
            kol = np.nonzero(govde[:, x_])[0]
            if not len(kol):
                continue
            y_ = int(kol.min() + (kol.max() - kol.min()) * (0.06 + 0.2 * rng.random()))
            r_ = L_ * (0.008 + 0.01 * rng.random())
            ekboya.append((((xx - x_) ** 2 + (yy - y_) ** 2 < r_ * r_) * 0.9, np.array([0.90, 0.88, 0.80])))
            cizgi_ciz(cv2.ellipse2Poly((x_, y_), (int(r_), int(r_)), 0, 0, 360, 20), L_ * 0.002, 0.75, True)
            cizgi_ciz(cv2.ellipse2Poly((x_, y_), (max(1, int(r_ * 0.35)), max(1, int(r_ * 0.35))), 0, 0, 360, 30), L_ * 0.002, 0.6, True)
    elif oz == "fener":                           # the scribe: lines of writing along its side
        for k_ in range(4):
            y_ = by0 + (by1 - by0) * (0.38 + 0.1 * k_)
            x0_ = bx0 + (bx1 - bx0) * (0.3 + 0.03 * k_); x1_ = bx0 + (bx1 - bx0) * (0.62 - 0.04 * k_)
            xs_ = np.linspace(x0_, x1_, 60)
            ys_ = y_ + L_ * 0.006 * np.sin(xs_ * 0.9) * (rng.random(60) * 0.5 + 0.7)
            cizgi_ciz(list(zip(xs_, ys_)), L_ * 0.003, 0.7)
murekkep = np.clip(murekkep, 0, 1)

# ---------------------------------------------------------------- compose
siluet = np.clip(A, 0, 1)                         # paper stops at the pen line
if agiz_boya is not None:
    agz, dis = agiz_boya
    yik = yik * (1 - agz[..., None]) + np.array([0.12, 0.15, 0.19]) * agz[..., None]
    yik = yik * (1 - dis[..., None]) + np.array([0.93, 0.91, 0.84]) * dis[..., None]
    siluet = np.maximum(siluet, agz)
    k_ = cv2.dilate(dis, np.ones((3, 3), np.uint8)) - dis
    murekkep = np.maximum(murekkep, np.clip(k_, 0, 1) * 0.7)
if yem is not None:
    yik = yik * (1 - yem[..., None]) + np.array([0.96, 0.86, 0.48]) * yem[..., None]
    siluet = np.maximum(siluet, yem)
yik = np.clip(yik * (yik_carp[..., None] if np.ndim(yik_carp) else yik_carp), 0, 1)
for m_, c_ in ekboya:
    yik = yik * (1 - m_[..., None]) + c_ * m_[..., None]
if goz_boya is not None:
    gm_, g_ = goz_boya
    yik = yik * (1 - gm_[..., None]) + g_ * gm_[..., None]
rgb = yik * siluet[..., None] + KAGIT * (1 - siluet[..., None])
rgb = rgb * (1 - murekkep[..., None]) + MUREKKEP * murekkep[..., None]
alfa = np.clip(np.maximum(siluet, murekkep), 0, 1)
ys, xs = np.nonzero(alfa > 0.02)
pay = int(0.03 * W)
y0, y1 = max(0, ys.min() - pay), min(H, ys.max() + pay)
x0, x1 = max(0, xs.min() - pay), min(W, xs.max() + pay)
out = np.dstack([rgb, alfa])[y0:y1, x0:x1]
oran = GEN_CIK / out.shape[1]
out = cv2.resize(out, (GEN_CIK, int(round(out.shape[0] * oran))), interpolation=cv2.INTER_AREA)
bgra = (np.clip(out[..., [2, 1, 0, 3]], 0, 1) * 255 + 0.5).astype(np.uint8)
cv2.imwrite(CIKTI, bgra)
print("PLAKA_SON", TUR, CIKTI, bgra.shape)
