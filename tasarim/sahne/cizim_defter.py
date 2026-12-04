# Latif's sketchbook spread: an ink drawing on paper, written to defter_cizim.png (next to bayrak.png).
# Left page: a finished sea bream with a few lines of notes. Right page (under his pencil): the island
# across the water, stone houses and a small stone mosque, a cypress, a boat with a lateen sail; the lower
# corner is still unfinished.
# Deterministic (fixed seed), so every clip draws the same page. Run: python cizim_defter.py
import os
import numpy as np
import cv2

W, H = 1024, 724                      # spread 0.34 x 0.24 m
KAGIT = (224, 237, 244)               # BGR of #F4EDE0, same paper as the "sayfa" material
MUREKKEP = (56, 64, 74)               # BGR of #4A4038, brown-grey ink
SOLUK = (150, 165, 178)               # light pencil guide lines
rng = np.random.default_rng(1707)
img = np.full((H, W, 3), KAGIT, np.uint8)
S = 4                                 # draw at 4x and downsample for clean anti-aliasing
buyuk = cv2.resize(img, (W * S, H * S), interpolation=cv2.INTER_NEAREST)


def titrek(pts, genlik=1.2, adim=6.0):
    """Resample a polyline and add smooth hand wobble (pixels at final scale)."""
    pts = np.asarray(pts, float)
    seg = np.hypot(*np.diff(pts, axis=0).T)
    L = np.concatenate([[0], np.cumsum(seg)])
    n = max(2, int(L[-1] / adim))
    t = np.linspace(0, L[-1], n)
    x = np.interp(t, L, pts[:, 0]); y = np.interp(t, L, pts[:, 1])
    k = rng.normal(0, 1, (2, n + 8))
    ker = np.ones(7) / 7
    dx = np.convolve(k[0], ker, "same")[4:4 + n] * genlik
    dy = np.convolve(k[1], ker, "same")[4:4 + n] * genlik
    return np.stack([x + dx, y + dy], 1)


def cizgi(pts, kalin=2.2, renk=MUREKKEP, genlik=1.0):
    p = (titrek(pts, genlik) * S).astype(np.int32)
    cv2.polylines(buyuk, [p], False, renk, max(1, int(kalin * S)), cv2.LINE_AA)


def kapali(pts, kalin=2.2, renk=MUREKKEP):
    pts = list(pts) + [pts[0]]
    cizgi(pts, kalin, renk)


def doldur(pts, renk=MUREKKEP):
    p = (np.asarray(pts, float) * S).astype(np.int32)
    cv2.fillPoly(buyuk, [p], renk, cv2.LINE_AA)


BOS = []                              # outlines the water strokes stay out of (boat and sail)


def tarama(x0, x1, y, uzun=(10, 26), aralik=(6, 18), kalin=1.6, olas=1.0):
    """Short horizontal water strokes along one row, skipping the blank boxes."""
    x = x0
    while x < x1:
        L = rng.uniform(*uzun)
        bos = any(max(cv2.pointPolygonTest(o, (float(xx), float(y)), True) for xx in np.linspace(x, x + L, 5)) > -6
                  for o in BOS)
        if rng.random() < olas and not bos:
            cizgi([(x, y), (min(x1, x + L), y + rng.uniform(-0.8, 0.8))], kalin, genlik=0.4)
        x += L + rng.uniform(*aralik)


# ---- left page: sea bream study + notes ---------------------------------------------------------
ox, oy = 110, 250
govde_ust = [(ox + t, oy - 70 * np.sin(np.pi * t / 300) ** 0.8) for t in np.linspace(0, 300, 40)]
govde_alt = [(ox + t, oy + 52 * np.sin(np.pi * t / 300) ** 0.9) for t in np.linspace(0, 300, 40)]
cizgi(govde_ust, 2.6); cizgi(govde_alt, 2.6)
kuyruk = [(ox + 296, oy - 4), (ox + 350, oy - 44), (ox + 338, oy), (ox + 352, oy + 40), (ox + 296, oy + 4)]
cizgi(kuyruk, 2.4)
cizgi([(ox + 70, oy - 60), (ox + 120, oy - 98), (ox + 190, oy - 92), (ox + 240, oy - 52)], 2.0)   # dorsal fin
for i in range(9):
    fx = ox + 82 + i * 18
    cizgi([(fx, oy - 64 + i * 0.5), (fx + 6, oy - 92 + abs(i - 4) * 2.5)], 1.3)
cizgi([(ox + 150, oy + 50), (ox + 190, oy + 74), (ox + 210, oy + 46)], 1.8)                   # anal fin
cizgi([(ox + 62, oy - 46), (ox + 54, oy - 6), (ox + 66, oy + 36)], 2.0)                         # gill
cv2.circle(buyuk, (int((ox + 34) * S), int((oy - 18) * S)), int(8 * S), MUREKKEP, int(2 * S), cv2.LINE_AA)
cv2.circle(buyuk, (int((ox + 35) * S), int((oy - 18) * S)), int(3.5 * S), MUREKKEP, -1, cv2.LINE_AA)
cizgi([(ox + 2, oy + 6), (ox + 18, oy + 12)], 1.8)                                              # mouth
cizgi([(ox + 80, oy + 8), (ox + 270, oy + 2)], 1.2)                                             # lateral line
for i in range(22):                                                                              # scale hatching, upper back
    sx = ox + 90 + i * 9
    cizgi([(sx, oy - 40), (sx + 12, oy - 20)], 1.0, genlik=0.3)
cizgi([(ox + 90, oy + 120), (ox + 360, oy + 120)], 1.4, SOLUK)                                  # ground shadow guide
y = oy + 190
for satir in range(6):                                                                           # notes: handwriting rhythm
    x = 80 + (30 if satir == 0 else 0)
    son = 430 - rng.uniform(0, 140) if satir < 5 else 260
    while x < son:
        L = rng.uniform(18, 60)
        pts = [(x + t, y + 4 * np.sin(t * 0.55 + rng.uniform(0, 6)) * rng.uniform(0.5, 1.0)) for t in np.linspace(0, L, 12)]
        cizgi(pts, 1.5, genlik=0.4)
        x += L + rng.uniform(10, 16)
    y += 34

# ---- right page: the island across the water, in progress ---------------------------------------
px0, px1 = 560, 980
ufuk = 360
cizgi([(px0, ufuk), (px1, ufuk)], 1.3, SOLUK)                                                    # horizon guide
ada = [(560, ufuk), (600, 330), (640, 300), (690, 262), (730, 236), (770, 228), (820, 246),
       (860, 280), (900, 312), (940, 340), (975, ufuk)]
cizgi(ada, 2.6)
# Aegean stone village, not the white-cube postcard: rubble-stone houses with hipped tile roofs,
# and on the crest a small stone mosque with a low dome and a slim minaret.
evler = [(600, 330, 28, 18), (640, 326, 32, 20), (684, 322, 26, 20), (628, 302, 28, 18),
         (668, 294, 30, 20), (704, 264, 28, 20), (812, 262, 26, 18)]
for (ex, ey, w, h) in evler:
    doldur([(ex - 3, ey), (ex + 5, ey - 9), (ex + w - 5, ey - 9), (ex + w + 3, ey), (ex + w, ey + h), (ex, ey + h)], KAGIT)
    kapali([(ex, ey), (ex + w, ey), (ex + w, ey + h), (ex, ey + h)], 1.8)
    kapali([(ex - 3, ey), (ex + 5, ey - 9), (ex + w - 5, ey - 9), (ex + w + 3, ey)], 1.6)        # hipped roof
    for k in range(3):                                                                           # tile strokes
        tx = ex + 7 + k * (w - 14) / 2
        cizgi([(tx, ey - 7), (tx - 2, ey - 1)], 1.0, genlik=0.2)
    doldur([(ex + w * 0.28, ey + h * 0.32), (ex + w * 0.44, ey + h * 0.32),
            (ex + w * 0.44, ey + h * 0.62), (ex + w * 0.28, ey + h * 0.62)])                     # small window
    for k in range(2):                                                                           # rubble stone marks
        sx_, sy_ = ex + rng.uniform(0.6, 0.9) * w, ey + rng.uniform(0.25, 0.85) * h
        cizgi([(sx_ - 2.5, sy_), (sx_ + 2.5, sy_ + 0.5)], 1.0, genlik=0.2)
mx0, mx1, mu, ma = 746, 786, 222, 248                                                           # mosque body
doldur([(mx0, ma), (mx0, mu)] + [(766 + 18 * np.cos(a), mu - 14 * np.sin(a)) for a in np.linspace(np.pi, 0, 24)]
       + [(mx1, mu), (mx1, ma)], KAGIT)
doldur([(792, ma), (792, 174), (796, 152), (800, 174), (800, ma)], KAGIT)
kapali([(mx0, mu), (mx1, mu), (mx1, ma), (mx0, ma)], 2.0)
for k, yy in enumerate((231, 240)):                                                              # stone courses
    cizgi([(mx0 + 1, yy), (mx1 - 1, yy)], 1.0, genlik=0.25)
    for xx in np.arange(mx0 + 6 + 5 * k, mx1 - 3, 10):
        cizgi([(xx, yy - 9 if yy == 231 else yy - 9), (xx, yy)], 0.9, genlik=0.15)
kapi = [(762, ma)] + [(766 + 4 * np.cos(a), 238 - 4 * np.sin(a)) for a in np.linspace(np.pi, 0, 9)] + [(770, ma)]
cizgi(kapi, 1.6)                                                                                 # arched door
kubbe = [(766 + 17 * np.cos(a), mu - 13 * np.sin(a)) for a in np.linspace(np.pi, 0, 24)]
cizgi([(748, mu), (784, mu)], 1.6); cizgi(kubbe, 2.0)                                           # drum and dome
cizgi([(766, mu - 13), (766, mu - 21)], 1.3)                                                     # finial
cizgi([(763, mu - 23), (766, mu - 26), (769, mu - 23)], 1.1, genlik=0.1)
cizgi([(792, ma), (792, 188)], 1.8); cizgi([(800, ma), (800, 188)], 1.8)                        # minaret shaft
cizgi([(788, 188), (804, 188)], 1.8); cizgi([(789, 183), (803, 183)], 1.2)                      # balcony (serefe)
for xx in (791, 796, 801):
    cizgi([(xx, 183), (xx, 188)], 0.9, genlik=0.1)
cizgi([(793, 183), (793, 174)], 1.5); cizgi([(799, 183), (799, 174)], 1.5)
cizgi([(792, 174), (796, 152), (800, 174)], 1.7)                                                 # pointed cap
cizgi([(792, 214), (800, 214)], 1.0)                                                             # shaft ring
servi = [(880, 300)] + [(880 - 9 * np.sin(np.pi * t) ** 0.7, 300 - 120 * t) for t in np.linspace(0, 1, 14)] + \
        [(880 + 9 * np.sin(np.pi * t) ** 0.7, 180 + 120 * t) for t in np.linspace(0, 1, 14)]
doldur(servi)                                                                                    # cypress, inked solid
for i in range(7):                                                                               # light slope hatching, east side
    hx = 836 + i * 12
    cizgi([(hx, 272 + i * 6.5), (hx - 10, 290 + i * 6.5)], 1.0, genlik=0.3)
bx, by = 640, 470
BOS.append(np.array([(bx, by), (bx + 30, by + 24), (bx + 120, by + 24), (bx + 150, by - 2),
                     (bx + 142, by - 140), (bx + 150, by - 150), (bx + 10, by - 18)], np.float32))
for r_, yy in enumerate(range(ufuk + 14, 600, 22)):                                              # water: fades toward the unfinished corner
    tarama(px0 + r_ * 4, px1 - r_ * 26, yy, olas=max(0.25, 1.0 - r_ * 0.07))
bx, by = 640, 470                                                                                # boat with lateen sail
cizgi([(bx, by), (bx + 30, by + 24), (bx + 120, by + 24), (bx + 150, by - 2)], 2.6)
cizgi([(bx, by), (bx + 150, by - 2)], 1.8)
cizgi([(bx + 70, by + 2), (bx + 70, by - 120)], 2.2)                                             # mast
cizgi([(bx + 10, by - 18), (bx + 150, by - 150)], 2.2)                                           # yard
cizgi([(bx + 20, by - 26), (bx + 110, by - 8), (bx + 142, by - 140)], 1.8)                      # sail
for i in range(6):
    t = (i + 1) / 7
    cizgi([(bx + 20 + 120 * t, by - 26 - 116 * t), (bx + 40 + 70 * t, by - 22 + 12 * t)], 1.0, genlik=0.3)
for gx, gy, s in ((690, 150, 1.0), (760, 120, 0.8), (930, 170, 0.7)):                            # gulls
    cizgi([(gx - 14 * s, gy + 4 * s), (gx - 6 * s, gy - 3 * s), (gx, gy + 3 * s),
           (gx + 6 * s, gy - 3 * s), (gx + 14 * s, gy + 4 * s)], 1.6)
cizgi([(900, 560), (960, 548), (975, 600)], 1.2, SOLUK)                                          # guide lines not yet inked
cizgi([(860, 620), (940, 612)], 1.2, SOLUK)

img = cv2.resize(buyuk, (W, H), interpolation=cv2.INTER_AREA)
cv2.line(img, (W // 2, 0), (W // 2, H), (205, 218, 226), 2, cv2.LINE_AA)                          # gutter shadow
yol = os.path.join(os.path.dirname(os.path.abspath(__file__)), "defter_cizim.png")
cv2.imwrite(yol, img)
print(yol)
