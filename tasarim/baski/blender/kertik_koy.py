"""Kertik koy sahnesi: hareketli tahta baskı kalıpları (Blender 5.3, Cycles).

Sahne renk taşımaz. Her nesne bir "kalıba" (Cycles ışık grubu) aittir ve beyaz
ışık yayar; su aynası bu ışığı yansıtır. Böylece her kalıbın geçişi, yansıması
dahil, gri bir maskedir. Renk, gün saati, sis ve kâğıt dokusu uygulamada
(WebGL) verilir.

Kalıplar:
  p1  uzak dağlar, üç ton (0.33 / 0.66 / 1.0) ve yansımaları
  p2  yakın koyu mürekkep: kayalık, çamlar, iskele, martılar
  p3  su çizgileri (dalga sırtları)
  p4  sıcak ayrıntı: kulübe duvarı ve kayık (0.5), pencere (1.0)

Kullanım (blender -b --factory-startup --python kertik_koy.py -- <komut>):
  insa                      sahneyi kur, kertik_koy.blend olarak kaydet
  kare  <seviye> <kare>     tek kare EXR (önizleme)
  dongu <seviye>            döngünün tüm kareleri EXR
Seviyeler: S0 (rüzgâr) S1 S2 S3 (ayna gibi durgun).
"""
import bpy
import math
import os
import sys
import random

KOK = os.path.dirname(os.path.abspath(__file__))
CIKTI = os.path.normpath(os.path.join(KOK, "..", "_render"))
BLEND = os.path.join(KOK, "kertik_koy.blend")

FPS = 12
F = 192            # 16 sn döngü
EN, BOY = 480, 960  # kalıp çözünürlüğü (dikey 1:2)
KAM_Z = 2.6
KAM_ODAK = 34.0

SEVIYELER = {
    "S0": dict(genlik=0.15, chop=1.0, esik=0.38, kalinlik=0.06, sallanma=1.0),
    "S1": dict(genlik=0.05, chop=0.3, esik=0.50, kalinlik=0.05, sallanma=0.5),
    "S2": dict(genlik=0.02, chop=0.05, esik=0.64, kalinlik=0.04, sallanma=0.2),
    "S3": dict(genlik=0.004, chop=0.0, esik=0.80, kalinlik=0.03, sallanma=0.04),
}

# (dalga boyu m, yön derece, döngüde tur sayısı, ağırlık, faz)
# Tur sayısı tam sayı: her dalga döngü sonunda başladığı yere döner.
DALGALAR = [
    (4.6, 0.0, 1, 1.00, 0.0),
    (3.0, 13.0, 2, 0.60, 1.3),
    (2.2, -18.0, 2, 0.45, 2.1),
    (7.4, 6.0, 1, 0.55, 4.0),
]
CHOP = [
    (0.95, 27.0, 3, 0.40, 0.7),
    (0.70, -33.0, 4, 0.32, 3.3),
    (1.30, 50.0, 3, 0.28, 5.1),
]


# ---------------------------------------------------------------- yardımcılar
def malzeme_isik(ad, guc):
    m = bpy.data.materials.get(ad) or bpy.data.materials.new(ad)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (1, 1, 1, 1)
    em.inputs["Strength"].default_value = guc
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(em.outputs[0], out.inputs["Surface"])
    return m


def nesne_ekle(ad, mesh, malzeme, kalip):
    o = bpy.data.objects.new(ad, mesh)
    bpy.context.scene.collection.objects.link(o)
    o.data.materials.append(malzeme)
    o.lightgroup = kalip
    return o


def mesh_poligon(ad, noktalar, kalinlik=0.0):
    """XZ düzleminde (y sabit) dolu poligon; kalinlik>0 ise y yönünde katı."""
    me = bpy.data.meshes.new(ad)
    n = len(noktalar)
    v = [(x, 0.0, z) for x, z in noktalar]
    if kalinlik > 0:
        v += [(x, kalinlik, z) for x, z in noktalar]
        yuzler = [list(range(n))[::-1], list(range(n, 2 * n))]
        for i in range(n):
            j = (i + 1) % n
            yuzler.append([i, j, n + j, n + i])
    else:
        yuzler = [list(range(n))]
    me.from_pydata(v, [], yuzler)
    me.validate()
    return me


def sirt(xs, temel, tohum, puruz, oktav=6):
    """Kesirli gürültüyle dağ sırtı profili (1B, tohumlu)."""
    r = random.Random(tohum)
    fazlar = [(r.uniform(0, 1000), r.uniform(0.8, 1.25)) for _ in range(oktav)]
    out = []
    for x in xs:
        h = temel(x)
        a, f = puruz, 1.0 / 140.0
        for k in range(oktav):
            ph, fm = fazlar[k]
            h += a * (math.sin(x * f * fm + ph) * 0.6 + math.sin(x * f * fm * 2.13 + ph * 1.7) * 0.4)
            a *= 0.52
            f *= 2.05
        out.append(h)
    return out


def perde(ad, y, x0, x1, temel, tohum, puruz, kalip, guc, n=260):
    """Uzak dağ katmanı: kamera karşısında duran dikey perde (baskı dekoru)."""
    xs = [x0 + (x1 - x0) * i / (n - 1) for i in range(n)]
    zs = sirt(xs, temel, tohum, puruz)
    nokta = [(x, max(z, 0.4)) for x, z in zip(xs, zs)]
    nokta += [(x1, -30.0), (x0, -30.0)]
    me = mesh_poligon(ad, nokta)
    o = nesne_ekle(ad, me, malzeme_isik(f"m_{kalip}_{guc:.2f}", guc), kalip)
    o.location = (0, y, 0)
    return o


# ---------------------------------------------------------------- su
def su_malzemesi():
    m = bpy.data.materials.new("m_su")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    L = nt.links

    def val(ad, v):
        n = nt.nodes.new("ShaderNodeValue")
        n.name = n.label = ad
        n.outputs[0].default_value = v
        return n.outputs[0]

    def mt(op, a, b=None, c=None):
        n = nt.nodes.new("ShaderNodeMath")
        n.operation = op
        for i, v in enumerate((a, b, c)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                L.new(v, n.inputs[i])
        return n.outputs[0]

    geo = nt.nodes.new("ShaderNodeNewGeometry")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    L.new(geo.outputs["Position"], sep.inputs[0])
    x, y = sep.outputs[0], sep.outputs[1]

    tau = val("tau", 0.0)
    genlik = val("genlik", 0.05)
    chop = val("chop", 0.0)
    esik = val("esik", 0.8)
    kalin = val("kalinlik", 0.06)

    def toplam(liste, carpan=None):
        s = None
        w_top = 0.0
        for lam, deg, tur, w, ph in liste:
            k = 2 * math.pi / lam
            dx, dy = math.sin(math.radians(deg)) * k, -math.cos(math.radians(deg)) * k
            arg = mt("MULTIPLY_ADD", x, dx, mt("MULTIPLY_ADD", y, dy, mt("MULTIPLY_ADD", tau, -2 * math.pi * tur, ph)))
            t = mt("MULTIPLY", mt("SINE", arg), w)
            s = t if s is None else mt("ADD", s, t)
            w_top += w
        if carpan is not None:
            s = mt("MULTIPLY", s, carpan)
        return s, w_top

    ana, w_ana = toplam(DALGALAR)
    kir, w_kir = toplam(CHOP, chop)
    h_ham = mt("ADD", ana, kir)
    w_toplam = mt("MULTIPLY_ADD", chop, w_kir, w_ana)
    hn = mt("DIVIDE", h_ham, w_toplam)                  # yaklaşık -1..1
    h = mt("MULTIPLY", hn, genlik)                      # metre

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Distance"].default_value = 1.0
    bump.inputs["Strength"].default_value = 1.0
    L.new(h, bump.inputs["Height"])

    try:
        gl = nt.nodes.new("ShaderNodeBsdfGlossy")
    except RuntimeError:
        gl = nt.nodes.new("ShaderNodeBsdfAnisotropic")
    gl.inputs["Color"].default_value = (1, 1, 1, 1)
    gl.inputs["Roughness"].default_value = 0.0
    L.new(bump.outputs["Normal"], gl.inputs["Normal"])

    # dalga sırtı çizgisi: hn eşiği aşınca
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.interpolation_type = "SMOOTHSTEP"
    L.new(hn, mr.inputs["Value"])
    L.new(mt("SUBTRACT", esik, kalin), mr.inputs["From Min"])
    L.new(esik, mr.inputs["From Max"])
    mr.inputs["To Min"].default_value = 0.0
    mr.inputs["To Max"].default_value = 1.0
    # uzaklıkla incelip kaybolur
    cam = nt.nodes.new("ShaderNodeCameraData")
    sol = nt.nodes.new("ShaderNodeMapRange")
    sol.clamp = True
    L.new(cam.outputs["View Distance"], sol.inputs["Value"])
    sol.inputs["From Min"].default_value = 22.0
    sol.inputs["From Max"].default_value = 95.0
    sol.inputs["To Min"].default_value = 1.0
    sol.inputs["To Max"].default_value = 0.0
    # kontur: yalnız hn == esik eş-yükselti çizgisi (gravür suyu)
    mr2 = nt.nodes.new("ShaderNodeMapRange")
    mr2.interpolation_type = "SMOOTHSTEP"
    L.new(hn, mr2.inputs["Value"])
    L.new(esik, mr2.inputs["From Min"])
    L.new(mt("ADD", esik, kalin), mr2.inputs["From Max"])
    mr2.inputs["To Min"].default_value = 1.0
    mr2.inputs["To Max"].default_value = 0.0
    serit = mt("MULTIPLY", mr.outputs[0], mr2.outputs[0])
    cizgi = mt("MULTIPLY", serit, sol.outputs[0])

    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (1, 1, 1, 1)
    L.new(cizgi, em.inputs["Strength"])
    add = nt.nodes.new("ShaderNodeAddShader")
    L.new(gl.outputs[0], add.inputs[0])
    L.new(em.outputs[0], add.inputs[1])
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    L.new(add.outputs[0], out.inputs["Surface"])
    return m


# ---------------------------------------------------------------- sahne
def insa():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.name = "koy"
    sc.render.fps = FPS
    sc.frame_start, sc.frame_end = 1, F
    sc.render.resolution_x, sc.render.resolution_y = EN, BOY
    sc.render.resolution_percentage = 100

    vl = sc.view_layers[0]
    for k in ("p1", "p2", "p3", "p4"):
        vl.lightgroups.add(name=k)

    w = bpy.data.worlds.new("bos")
    w.use_nodes = True
    bg = w.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Strength"].default_value = 0.0
    sc.world = w

    # kamera: yatay bakış, ufuk kaydırma ile hafif aşağıda (baskı kamerası, dikeyler dik)
    cd = bpy.data.cameras.new("kamera")
    cd.lens = KAM_ODAK
    cd.sensor_fit = "VERTICAL"
    cd.sensor_height = 24.0
    cd.shift_y = 0.03
    cd.clip_end = 20000
    kam = bpy.data.objects.new("kamera", cd)
    sc.collection.objects.link(kam)
    kam.location = (0, 0, KAM_Z)
    kam.rotation_euler = (math.radians(90), 0, 0)
    sc.camera = kam

    # su
    me = bpy.data.meshes.new("su")
    S = 9000
    me.from_pydata([(-S, -5, 0), (S, -5, 0), (S, S, 0), (-S, S, 0)], [], [[0, 1, 2, 3]])
    su = bpy.data.objects.new("su", me)
    sc.collection.objects.link(su)
    su.data.materials.append(su_malzemesi())
    su.lightgroup = "p3"

    yarim = lambda y: y * (12.0 / KAM_ODAK) * 0.5  # y uzaklığında çerçevenin yarı eni (yaklaşık)
    t = lambda y, derece: y * math.tan(math.radians(derece))  # açıdan yüksekliğe

    # p1: uzak dağlar (fiyort: yanlarda dik duvarlar, ortada açıklık)
    Y3 = 2600.0
    perde("uzak_3", Y3, -yarim(Y3) * 1.4, yarim(Y3) * 1.4,
          lambda x: t(Y3, 2.2) + t(Y3, 0.9) * math.cos(x / (yarim(Y3) * 0.55)),
          tohum=31, puruz=t(Y3, 0.8), kalip="p1", guc=0.33)
    Y2 = 1350.0
    perde("uzak_2", Y2, -yarim(Y2) * 1.3, yarim(Y2) * 1.3,
          lambda x: t(Y2, 1.2) + t(Y2, 7.5) * max(0.0, abs(x + yarim(Y2) * 0.18) / yarim(Y2) - 0.18) ** 1.25,
          tohum=7, puruz=t(Y2, 0.9), kalip="p1", guc=0.66)
    Y1 = 560.0
    perde("uzak_1", Y1, -yarim(Y1) * 1.25, yarim(Y1) * 1.25,
          lambda x: -t(Y1, 1.5) + t(Y1, 15.0) * max(0.0, abs(x - yarim(Y1) * 0.08) / yarim(Y1) - 0.32) ** 1.05,
          tohum=113, puruz=t(Y1, 1.1), kalip="p1", guc=1.0)

    # p2: yakın kayalık (sol önde), çamlar, iskele, kayık bağı, martılar
    koyu = malzeme_isik("m_p2", 1.0)
    sicak = malzeme_isik("m_p4_duvar", 0.5)
    pencere = malzeme_isik("m_p4_pencere", 1.0)

    YK = 92.0
    xs = [-26 + i * 0.25 for i in range(int(26 / 0.25) + 1)]
    r = random.Random(5)
    kaya = []
    for x in xs:
        u = (x + 26) / 26.0  # 0 solda, 1 kıyı ucunda
        z = 25.0 * (1 - u) ** 1.55 + 2.2 * math.sin(u * 9.3) * (1 - u) ** 0.7 + 1.4 * max(0.0, math.sin(u * 3.0 + 0.4)) * (1 - u) + r.uniform(-0.15, 0.15)
        kaya.append((x, max(z, 0.0) if u < 0.97 else 0.0))
    kaya += [(0.0, -3.0), (-26.0, -3.0)]
    o = nesne_ekle("kayalik", mesh_poligon("kayalik", kaya, kalinlik=14.0), koyu, "p2")
    o.location = (0, YK, 0)

    def kaya_z(x):
        best = min(kaya[:-2], key=lambda p: abs(p[0] - x))
        return best[1]

    # kulübe
    kx, kz = -9.2, kaya_z(-9.2) - 0.2
    duvar = [(-2.3, 0), (2.3, 0), (2.3, 2.6), (-2.3, 2.6)]
    o = nesne_ekle("kulube", mesh_poligon("kulube", duvar, kalinlik=3.4), sicak, "p4")
    o.location = (kx, YK - 3.5, kz)
    cati = [(-2.9, 2.45), (2.9, 2.45), (0.0, 4.5)]
    o = nesne_ekle("cati", mesh_poligon("cati", cati, kalinlik=3.8), koyu, "p2")
    o.location = (kx, YK - 3.7, kz)
    pen = [(-0.45, 0.9), (0.45, 0.9), (0.45, 1.75), (-0.45, 1.75)]
    o = nesne_ekle("pencere", mesh_poligon("pencere", pen, kalinlik=0.05), pencere, "p4")
    o.location = (kx + 0.7, YK - 3.56, kz)

    # çamlar (üç katlı koni)
    for i, (cx, boy) in enumerate([(-15.5, 11.5), (-13.2, 9.0), (-5.2, 6.4), (-18.5, 13.0)]):
        cz = kaya_z(cx) - 0.3
        for k in range(3):
            bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=boy * (0.26 - 0.06 * k),
                                            depth=boy * 0.48, location=(cx, YK + 1.5, cz + boy * (0.28 + 0.24 * k)))
            c = bpy.context.active_object
            c.name = f"cam_{i}_{k}"
            c.data.materials.append(koyu)
            c.lightgroup = "p2"
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.18, depth=boy * 0.3,
                                            location=(cx, YK + 1.5, cz + boy * 0.12))
        g = bpy.context.active_object
        g.data.materials.append(koyu)
        g.lightgroup = "p2"

    # iskele: kıyıdan suya, kameraya doğru çapraz
    a, b = (-3.0, YK - 2.0), (3.8, YK - 26.0)
    n_kazik = 7
    for i in range(n_kazik):
        u = i / (n_kazik - 1)
        px, py = a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.11, depth=2.6, location=(px, py, -0.3))
        k = bpy.context.active_object
        k.data.materials.append(koyu)
        k.lightgroup = "p2"
    uzun = math.dist(a, b)
    bpy.ops.mesh.primitive_cube_add(size=1, location=((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.95))
    d = bpy.context.active_object
    d.name = "iskele"
    d.scale = (1.2, uzun, 0.12)
    d.rotation_euler = (0, 0, math.atan2(b[0] - a[0], b[1] - a[1]) * -1)
    d.data.materials.append(koyu)
    d.lightgroup = "p2"

    # kayık (iskele ucuna bağlı)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=1.0, location=(5.6, YK - 24.0, 0.15))
    kayik = bpy.context.active_object
    kayik.name = "kayik"
    kayik.scale = (0.75, 2.2, 0.42)
    kayik.data.materials.append(sicak)
    kayik.lightgroup = "p4"
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.36))
    kenar = bpy.context.active_object
    kenar.name = "kayik_kenar"
    kenar.scale = (1.55, 4.5, 0.12)
    kenar.parent = kayik
    kenar.location = (0, 0, 0.85)
    kenar.scale = (2.15, 2.1, 0.3)
    kenar.data.materials.append(koyu)
    kenar.lightgroup = "p2"

    # martılar
    for i, (mx, my, mz) in enumerate([(9.0, 170.0, 21.0), (-4.0, 210.0, 26.0)]):
        govde = bpy.data.objects.new(f"marti_{i}", None)
        sc.collection.objects.link(govde)
        govde.location = (mx, my, mz)
        for yon in (-1, 1):
            kanat = [(0, 0), (yon * 0.42, 0.16), (yon * 0.78, 0.06), (yon * 0.4, 0.06)]
            me = mesh_poligon(f"kanat_{i}_{yon}", kanat, kalinlik=0.12)
            k = nesne_ekle(f"kanat_{i}_{yon}", me, koyu, "p2")
            k.parent = govde
            k.scale = (1.6, 1.6, 1.6)

    ayarla_render(sc)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND)
    print("INSA_OK", BLEND)


def ayarla_render(sc):
    sc.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == "OPTIX"
    sc.cycles.device = "GPU"
    sc.cycles.samples = 48
    sc.cycles.use_adaptive_sampling = False
    sc.cycles.use_denoising = False
    sc.cycles.max_bounces = 2
    sc.cycles.diffuse_bounces = 0
    sc.cycles.glossy_bounces = 2
    sc.cycles.transmission_bounces = 0
    sc.cycles.volume_bounces = 0
    sc.cycles.transparent_max_bounces = 0
    sc.cycles.caustics_reflective = True
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.look = "None"
    # Dört kalıp tek RGBA EXR'a: R=p1 G=p2 B=p3 A=p4 (ışık grubu geçişlerinden)
    ng = bpy.data.node_groups.get("kaliplar") or bpy.data.node_groups.new("kaliplar", "CompositorNodeTree")
    ng.nodes.clear()
    if not any(s.in_out == "OUTPUT" for s in ng.interface.items_tree):
        ng.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    rl = ng.nodes.new("CompositorNodeRLayers")
    rl.scene = sc
    birles = ng.nodes.new("CompositorNodeCombineColor")
    for i, k in enumerate(("p1", "p2", "p3", "p4")):
        ayir = ng.nodes.new("CompositorNodeSeparateColor")
        ng.links.new(rl.outputs[f"Combined_{k}"], ayir.inputs[0])
        ng.links.new(ayir.outputs[0], birles.inputs[i])
    cik = ng.nodes.new("NodeGroupOutput")
    ng.links.new(birles.outputs[0], cik.inputs[0])
    sc.compositing_node_group = ng
    sc.render.use_compositing = True
    sc.render.use_sequencer = False
    isf = sc.render.image_settings
    try:
        isf.media_type = "IMAGE"
    except Exception:
        pass
    isf.file_format = "OPEN_EXR"
    isf.color_mode = "RGBA"
    isf.color_depth = "16"
    isf.exr_codec = "ZIP"
    sc.render.film_transparent = False


# ---------------------------------------------------------------- canlandırma
def seviye_uygula(sc, ad):
    s = SEVIYELER[ad]
    su = bpy.data.materials["m_su"].node_tree.nodes
    for k in ("genlik", "chop", "esik", "kalinlik"):
        su[k].outputs[0].default_value = s[k]
    # tau: 1. karede 0, F+1. karede 1 (doğrusal)
    tau = su["tau"].outputs[0]
    nt = bpy.data.materials["m_su"].node_tree
    if nt.animation_data:
        nt.animation_data_clear()
    tau.default_value = 0.0
    tau.keyframe_insert("default_value", frame=1)
    tau.default_value = 1.0
    tau.keyframe_insert("default_value", frame=F + 1)
    for fc in _fcurves(nt):
        for kp in fc.keyframe_points:
            kp.interpolation = "LINEAR"

    # kayık: dalgayla periyodik salınım
    kayik = bpy.data.objects["kayik"]
    taban = (5.6, 92.0 - 24.0, 0.15)
    if kayik.animation_data:
        kayik.animation_data_clear()
    for f in range(1, F + 2):
        u = (f - 1) / F
        a = s["sallanma"]
        kayik.location = (taban[0] + 0.12 * a * math.sin(2 * math.pi * u + 0.4),
                          taban[1],
                          taban[2] + 0.10 * a * math.sin(2 * math.pi * 2 * u))
        kayik.rotation_euler = (math.radians(1.8 * a * math.sin(2 * math.pi * 2 * u + 1.1)),
                                math.radians(3.5 * a * math.sin(2 * math.pi * 2 * u + 0.3)),
                                math.radians(-14 + 2.0 * a * math.sin(2 * math.pi * u)))
        kayik.keyframe_insert("location", frame=f)
        kayik.keyframe_insert("rotation_euler", frame=f)

    # martılar: döngüde bir tur süzülme, ara ara kanat çırpma
    for i in range(2):
        g = bpy.data.objects[f"marti_{i}"]
        merkez = [(9.0, 170.0, 21.0), (-4.0, 210.0, 26.0)][i]
        if g.animation_data:
            g.animation_data_clear()
        for f in range(1, F + 2):
            u = (f - 1) / F + i * 0.37
            g.location = (merkez[0] + 7.5 * math.cos(2 * math.pi * u),
                          merkez[1] + 18.0 * math.sin(2 * math.pi * u),
                          merkez[2] + 1.2 * math.sin(2 * math.pi * 2 * u))
            g.rotation_euler = (0, math.radians(8 * math.sin(2 * math.pi * u)), 0)
            g.keyframe_insert("location", frame=f)
            g.keyframe_insert("rotation_euler", frame=f)
            cirp = max(0.0, math.sin(2 * math.pi * u)) ** 2
            aci = math.radians(28 * cirp * math.sin(2 * math.pi * 10 * (f - 1) / F))
            for yon in (-1, 1):
                k = bpy.data.objects[f"kanat_{i}_{yon}"]
                if f == 1 and k.animation_data:
                    k.animation_data_clear()
                k.rotation_euler = (0, -yon * aci, 0)
                k.keyframe_insert("rotation_euler", frame=f)


def _fcurves(idblock):
    ad = idblock.animation_data
    if not ad or not ad.action:
        return []
    act = ad.action
    if hasattr(act, "fcurves") and len(getattr(act, "fcurves", [])):
        return list(act.fcurves)
    out = []
    for layer in getattr(act, "layers", []):
        for strip in layer.strips:
            for bag in strip.channelbags:
                out.extend(bag.fcurves)
    return out


def cek(seviye, kareler):
    bpy.ops.wm.open_mainfile(filepath=BLEND)
    sc = bpy.context.scene
    ayarla_render(sc)
    seviye_uygula(sc, seviye)
    hedef = os.path.join(CIKTI, seviye)
    os.makedirs(hedef, exist_ok=True)
    for f in kareler:
        sc.frame_set(f)
        sc.render.filepath = os.path.join(hedef, f"k_{f:04d}.exr")
        bpy.ops.render.render(write_still=True)
    print("CEK_OK", seviye, len(kareler))


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if not argv or argv[0] == "insa":
        insa()
    elif argv[0] == "kare":
        cek(argv[1], [int(argv[2])])
    elif argv[0] == "dongu":
        cek(argv[1], list(range(1, F + 1)))
