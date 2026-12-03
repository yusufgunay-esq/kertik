"""Loop seam check: first-vs-last frame difference against the typical step between neighbouring frames.
A seamless loop has a seam no larger than an ordinary frame step."""
import cv2, sys, numpy as np

for yol in sys.argv[1:]:
    v = cv2.VideoCapture(yol)
    fr = []
    while True:
        ok, f = v.read()
        if not ok:
            break
        fr.append(f.astype(np.int16))
    adim = [float(np.abs(fr[i + 1] - fr[i]).mean()) for i in range(len(fr) - 1)]
    dikis = float(np.abs(fr[0] - fr[-1]).mean())
    print(f"{yol.split('/')[-1]:22s} kare={len(fr):4d} dikis={dikis:6.3f} adim_ort={np.mean(adim):6.3f} adim_max={max(adim):6.3f} oran={dikis / np.mean(adim):5.2f}")
