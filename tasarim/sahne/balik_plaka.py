# Av defteri plates: one species per image, drawn the way Latif would draw it in his notebook.
# Blender gives form and light; plaka_son.py turns the passes into ink + watercolour.
# Three renders of the same pose, all transparent, snout to the right, left side to camera:
#   <out>_renk.png  painted colour, no line
#   <out>_cizgi.png Freestyle ink only (white bodies, warm ink)
#   <out>_uv.png    16-bit data: R,G = body (u, h) or fin (t, v); B = part id (body 1, fin .6, eye .3)
#   <out>_boy.png   16-bit data: R = body z * .5 + .5 (vertical body coordinate, for the gill cover)
#   blender -b --factory-startup --python balik_plaka.py -- <tur> <out_prefix> [width]
import bpy, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import baliklar as B

a = sys.argv[sys.argv.index("--") + 1:]
TUR, CIKTI = a[0], os.path.abspath(a[1])
GEN = int(a[2]) if len(a) > 2 else 1200
ORAN = 0.5

sc = B._sahne(GEN, ORAN)
sc.render.film_transparent = True
sc.view_settings.exposure = -0.2
if TUR == "vatoz":
    ob = B.vatoz_yap(1.0, konum=(0, 0, 0))
    ob.rotation_euler = (math.radians(62), 0, 0)
    B.canlandir(ob, "yuz", 1, 1)
    uz = 1.6
else:
    uz = 1.75
    if TUR == "kirlangic":                 # in a drawing the wing lies folded along the flank, a fan not a disc
        B.TURLER["kirlangic"]["gogus"] = (.72, .3, .38, .085, 8, 3, "kanat")
    arm = B.yap(TUR, uz, konum=(0, 0, 0))
    arm.rotation_euler = (0, 0, math.radians(-90))
    B.canlandir(arm, "yuz", 1, 1, faz=0.22)
cam, cd = B._yandan_kamera(None, 0, 1)
# frame the posed fish itself, whatever its shape (a sunfish is as tall as it is long)
from mathutils import Vector
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
xs, zs = [], []
for o in bpy.context.scene.objects:
    if o.type == "MESH":
        oe = o.evaluated_get(dg)
        for c in oe.bound_box:
            w_ = oe.matrix_world @ Vector(c)
            xs.append(w_.x); zs.append(w_.z)
bx, bz = max(xs) - min(xs), max(zs) - min(zs)
cd.ortho_scale = max(bx, bz / ORAN) * (1.4 if TUR == "fener" else 1.1)   # room for the lure
cam.location = ((max(xs) + min(xs)) / 2, -20, (max(zs) + min(zs)) / 2); cam.rotation_euler = (math.radians(90), 0, 0)
B.murekkep_cizgi(sc, GEN)
st = bpy.data.linestyles.get("murekkep")
k = GEN / 1200.0
if st:                                     # a fine nib: the drawing is small and close
    st.thickness = 1.5 * k
    st.color = (0.0, 0.0, 0.0)
    fc = st.thickness_modifiers.get("firca")
    if fc:
        fc.thickness_min, fc.thickness_max = 0.55 * k, 2.0 * k
sc.frame_set(1)


def cek(yol, derin="8", fs=False):
    sc.render.use_freestyle = fs
    im = sc.render.image_settings
    im.file_format = "PNG"; im.color_mode = "RGBA"; im.color_depth = derin
    sc.render.filepath = yol
    bpy.ops.render.render(write_still=True)


# species notes for the pen pass (gill cover, mouth), so plaka_son.py needs no Blender
import json
d_ = B.TURLER.get(TUR, {})
json.dump({k: d_.get(k) for k in ("solungac", "agiz", "goz", "ad")}, open(CIKTI + "_bilgi.json", "w"), ensure_ascii=False)

# 1. painted colour
cek(CIKTI + "_renk.png")

# swap every material for a flat emission; Standard view so data survives (decoded from sRGB later)
sc.view_settings.view_transform = "Standard"
sc.view_settings.exposure = 0.0
sc.view_settings.gamma = 1.0
sc.eevee.taa_render_samples = 1
sc.render.filter_size = 0.0
sc.world.node_tree.nodes["Background"].inputs[1].default_value = 0.0


def duz(m, kur):
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission"); em.inputs["Strength"].default_value = 1.0
    nt.links.new(em.outputs[0], out.inputs["Surface"])
    kur(nt, em)


def sabit(r, g, b):
    return lambda nt, em: setattr(em.inputs["Color"], "default_value", (r, g, b, 1.0))


def uvden(ad, parca, olcek=1.0, kay=0.0, kanal=("X", "Y")):
    def kur(nt, em):
        uv = nt.nodes.new("ShaderNodeUVMap"); uv.uv_map = ad
        s = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(uv.outputs[0], s.inputs[0])
        c = nt.nodes.new("ShaderNodeCombineXYZ")
        for i, kn in enumerate(kanal):
            mt = nt.nodes.new("ShaderNodeMath"); mt.operation = "MULTIPLY_ADD"
            nt.links.new(s.outputs[kn], mt.inputs[0])
            mt.inputs[1].default_value = olcek; mt.inputs[2].default_value = kay
            nt.links.new(mt.outputs[0], c.inputs[i])
        c.inputs[2].default_value = parca
        nt.links.new(c.outputs[0], em.inputs["Color"])
    return kur


mats = [m for m in bpy.data.materials if m.use_nodes and m.users]
print("PLAKA_MALZEME", [m.name for m in mats])

# 2. ink only: white bodies, black line
for m in mats:
    duz(m, sabit(1, 1, 1))
cek(CIKTI + "_cizgi.png", fs=True)

# 3. coordinates
for m in mats:
    if m.name.startswith("Balik_"):
        duz(m, uvden("balik", 1.0))
    elif m.name.startswith("Yuzgec_"):
        duz(m, uvden("yuzgec", 0.6))
    elif m.name.startswith("Goz_"):
        duz(m, sabit(0, 0, 0.3))
    else:
        duz(m, sabit(0, 0, 0))
cek(CIKTI + "_uv.png", "16")
for m in mats:
    if m.name.startswith("Balik_"):
        duz(m, uvden("boy", 1.0, 0.5, 0.5, ("Y", "X")))
cek(CIKTI + "_boy.png", "16")
print("PLAKA", TUR, CIKTI)
