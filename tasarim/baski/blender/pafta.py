"""PNG'leri yan yana tek paftada toplar: blender -b --python pafta.py -- cikti.png olcek a.png b.png ..."""
import sys, numpy as np, OpenImageIO as oiio
a = sys.argv[sys.argv.index("--") + 1:]
out, olcek, ler = a[0], float(a[1]), a[2:]
imgs = []
for y in ler:
    i = oiio.ImageBuf(y)
    s = i.spec()
    W, H = int(s.width * olcek), int(s.height * olcek)
    r = oiio.ImageBufAlgo.resize(i, roi=oiio.ROI(0, W, 0, H, 0, 1, 0, 3))
    imgs.append(np.asarray(r.get_pixels(oiio.UINT8)).reshape(H, W, -1)[:, :, :3])
H = max(i.shape[0] for i in imgs)
bos = 8
W = sum(i.shape[1] for i in imgs) + bos * (len(imgs) - 1)
sheet = np.full((H, W, 3), 245, np.uint8)
x = 0
for i in imgs:
    sheet[:i.shape[0], x:x + i.shape[1]] = i
    x += i.shape[1] + bos
o = oiio.ImageOutput.create(out); o.open(out, oiio.ImageSpec(W, H, 3, oiio.UINT8)); o.write_image(sheet); o.close()
print("PAFTA_OK", out, W, H)
