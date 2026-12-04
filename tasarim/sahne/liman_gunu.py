"""Harbour day (liman-gunu): Yusuf is aboard only while a session runs.
binis: he walks in along the quay, steps down into the boat and takes the tiller; Latif closes his
sketchbook and goes forward to the sail. inis: the way back. Variant "guverte": Latif waits aboard.

Seams: binis frame 1 = liman(guverte) frame 1, binis last frame = kalkis frame 1;
inis frame 1 = donus last frame, inis last frame = liman(guverte) frame 1."""
import math, os

import bpy
from mathutils import Matrix, Vector

import murettebat

HIZ_YURUME = 1.30                                  # m/s on stone
DONGU_TIK = 3200.0                                 # one full Bob_Walk cycle (two steps)
KULLANILAN_DONGU = 300                             # the idle loop this belongs to


def nesneler(p):
    """Every object belonging to a character (rig, body, clothes, held props)."""
    s = {p["arm"], p["body"], *p["parts"]}
    s.update(p["arm"].children_recursive)
    return list(s)


def gizle(objs, gizli, f=None):
    for o in objs:
        o.hide_render = o.hide_viewport = gizli
        if f is not None:
            o.keyframe_insert("hide_render", frame=f)
            o.keyframe_insert("hide_viewport", frame=f)


def _yumusak(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def _poz(arm):
    out = {}
    for b in arm.pose.bones:
        l, q, _ = b.matrix_basis.decompose()
        out[b.name] = (l.copy(), q.copy())
    return out


def _uzay(arm, P):
    """Armature-space rotation of every bone for a local pose dict."""
    R = {}
    for b in _sirali(arm):
        rest = b.matrix_local.to_3x3()
        ust = (R[b.parent.name] @ b.parent.matrix_local.to_3x3().inverted() @ rest) if b.parent else rest
        R[b.name] = ust @ P[b.name][1].to_matrix() if b.name in P else ust
    return R


def _sirali(arm):
    out = []

    def gez(b):
        out.append(b)
        for c in b.children:
            gez(c)
    for b in arm.data.bones:
        if b.parent is None:
            gez(b)
    return out


def _karistir(arm, A, B, w):
    """Blend two poses by the directions the bones point in, not by their local twists: a sitting leg
    solved by IK and a walking leg from a clip cancel their twist bones differently, and a local blend
    swings the shin over the head half way."""
    if w <= 0.0:
        return A
    if w >= 1.0:
        return B
    RA, RB = _uzay(arm, A), _uzay(arm, B)
    R, out = {}, {}
    for b in _sirali(arm):
        qa, qb = RA[b.name].to_quaternion(), RB[b.name].to_quaternion()
        if qa.dot(qb) < 0:
            qb = -qb
        R[b.name] = qa.slerp(qb, w).to_matrix()
        rest = b.matrix_local.to_3x3()
        ust = (R[b.parent.name] @ b.parent.matrix_local.to_3x3().inverted() @ rest) if b.parent else rest
        la = A[b.name][0] if b.name in A else B[b.name][0]
        out[b.name] = (la.lerp(B[b.name][0], w), (ust.inverted() @ R[b.name]).to_quaternion())
    return out


def _yaz(arm, P, f):
    for ad, (l, q) in P.items():
        b = arm.pose.bones[ad]
        b.rotation_mode = "QUATERNION"
        b.location, b.rotation_quaternion = l, q
        b.keyframe_insert("location", frame=f)
        b.keyframe_insert("rotation_quaternion", frame=f)


def _anim_sil(o):
    if o.animation_data:
        o.animation_data_clear()


class Hazirlik:
    """Latif's idle pose (frame 1 of the sketching loop) plus his sketchbook, taken from a throwaway
    second crew so the transition clips start and end exactly where the loop does."""

    def __init__(self, ctx):
        TK, SAHNE = ctx["TK"], ctx["SAHNE"]
        r0, z0 = TK.rotation_euler.copy(), TK.location.z
        once = set(bpy.data.objects)
        m2 = murettebat.murettebat(TK, "kitap", SAHNE)
        murettebat.canlandir(m2, TK, SAHNE, "kitap", 1, KULLANILAN_DONGU, dongu=2)
        bpy.context.scene.frame_set(1)
        bpy.context.view_layer.update()
        self.latif = _poz(m2["latif"]["arm"])
        self.latif_yer = m2["latif"]["arm"].matrix_basis.copy()      # boat-local
        self.cizim = [c for c in m2["cizim"] if (c[0] in ("defter", "kalem") and ("latif" in c))]
        yeni = [o for o in bpy.data.objects if o not in once]
        for o in yeni:
            bpy.data.objects.remove(o, do_unlink=True)
        _anim_sil(TK)
        TK.rotation_euler, TK.location.z = r0, z0

    def defter_kur(self, ctx):
        """Draw the sketchbook and pencil on the real Latif, posed as in the idle loop."""
        arm = ctx["EKIP"]["latif"]["arm"]
        asil = _poz(arm)
        for ad, (l, q) in self.latif.items():
            b = arm.pose.bones[ad]
            b.rotation_mode = "QUATERNION"; b.location, b.rotation_quaternion = l, q
        bpy.context.view_layer.update()
        once = set(bpy.data.objects)
        for tur, *a in self.cizim:
            if tur == "defter":
                ctx["kitap_kur"](tur, *a)
            else:
                k = ctx["cubuk"]("Kalem", Vector(a[0]), Vector(a[1]), 0.0026, ctx["M"]["kalem"], ctx["TK"], uc_oran=0.35)
                ctx["kemige_bagla"](k, arm, a[3])
        yeni = [o for o in bpy.data.objects if o not in once]
        for ad, (l, q) in asil.items():
            b = arm.pose.bones[ad]
            b.rotation_mode = "QUATERNION"; b.location, b.rotation_quaternion = l, q
        bpy.context.view_layer.update()
        return yeni


def _dondur(arm, ad, aci):
    """Pitch a bone (and what hangs on it) about its own head, around the armature's side axis."""
    b = arm.pose.bones[ad]
    h = b.head.copy()
    b.matrix = Matrix.Translation(h) @ Matrix.Rotation(aci, 4, "X") @ Matrix.Translation(-h) @ b.matrix
    bpy.context.view_layer.update()


class Yurume:
    """Bob_Walk on the MakeHuman rig, corrected and foot-locked from measurements on this very rig.

    The retarget carries joint rotations only, so on this rig both feet trail behind the hips and the
    planted shoe slides (a moonwalk). Here the trunk is stood up, each thigh is steered so its ankle
    follows a ground-true target (hedef), and the root advances at constant speed in step with it."""
    N = 64

    def __init__(self, arm):
        k = murettebat._klip("Bob_Walk")
        self.k = k
        self.a = __import__("xklip").Aktarici(k, arm)
        self.arm = arm
        rest = arm.data.bones
        self.taban = {n: rest[n].head_local.z for n in ("foot.L", "foot.R")}
        self.uc = {n: rest[n].tail_local.z for n in ("toe1-1.L", "toe1-1.R")}
        pb = arm.pose.bones
        ofs, govde = [], []
        for n in range(self.N):
            self._ham(n / self.N)
            kalca = (pb["upperleg01.L"].head + pb["upperleg01.R"].head) / 2
            ofs.append(pb["foot.L"].head.y - kalca.y)
            govde.append((kalca.y - pb["head"].head.y, pb["head"].head.z - kalca.z))
        self.yari = (max(ofs) - min(ofs)) / 2                 # the clip's own reach, centred under the hips
        self.adim_boyu = 4 * self.yari                        # one cycle: two stances, each 2 x reach
        self.bas = ofs.index(min(ofs)) / self.N               # phase of the left heel strike
        d, h = (sum(g[i] for g in govde) / len(govde) for i in (0, 1))
        self.govde = -math.asin(max(-0.5, min(0.5, (d - 0.05) / h)))    # a walker's head leads the hips by a hand
        print("YURUME erisim %.3f m, govde %.1f derece, bir dongu %.2f m, topuk fazi %.2f" % (
            self.yari, math.degrees(self.govde), self.adim_boyu, self.bas))

    def _ham(self, faz):
        self.a.poz(self.k.t0 + (faz % 1.0) * DONGU_TIK)
        bpy.context.view_layer.update()

    def hedef(self, u):
        """Where an ankle must be, fore (-) and aft (+) of the hips, u cycles after its heel strike.
        On the ground it travels back exactly as fast as the body goes forward; in the air it returns
        on a cubic that leaves and lands at that same speed, so it never skids at either end."""
        u %= 1.0
        A = self.yari
        if u < 0.5:
            return -A + 4 * A * u
        t = (u - 0.5) * 2
        m = 2 * A                                            # ground speed per swing duration
        t2, t3 = t * t, t * t * t
        return (2 * t3 - 3 * t2 + 1) * A + (t3 - 2 * t2 + t) * m + (-2 * t3 + 3 * t2) * -A + (t3 - t2) * m

    def poz(self, yol):
        u = yol / self.adim_boyu
        self._ham(self.bas + u)
        _dondur(self.arm, "spine05", self.govde)
        pb = self.arm.pose.bones
        kalca = (pb["upperleg01.L"].head.y + pb["upperleg01.R"].head.y) / 2
        for t, kay in (("L", 0.0), ("R", 0.5)):
            toplam = 0.0
            for _ in range(3):
                h = max(0.3, pb["upperleg01." + t].head.z - pb["foot." + t].head.z)
                a = (kalca + self.hedef(u + kay) - pb["foot." + t].head.y) / h
                a = max(-0.6, min(0.6, a))
                _dondur(self.arm, "upperleg01." + t, a)
                toplam += a
            _dondur(self.arm, "foot." + t, -toplam)           # the sole keeps the angle the clip gave it
        dz = -min([pb[n].head.z - z for n, z in self.taban.items()] + [pb[n].tail.z - z for n, z in self.uc.items()])
        return _poz(self.arm), dz


def _aci(a, b, w):
    return a + ((b - a + math.pi) % math.tau - math.pi) * w


class Yol:
    """One walk: points in world space ("kiyi") or on the boat ("tekne", rides with her), a duration per
    leg in seconds, an optional stride across the gunwale (leg index)."""

    def __init__(self, noktalar, sureler, t0, hz, TKw, adim=None):
        self.n, self.s, self.t0, self.TKw, self.adim = noktalar, [x * hz for x in sureler], t0, TKw, adim
        self.t1 = t0 + sum(self.s)

    def dunya(self, i, f):
        yer, p = self.n[i]
        return Vector(p) if yer == "kiyi" else self.TKw[f] @ Vector(p)

    def an(self, f, fk):
        """(world point, heading, distance walked) at time f; fk = the keyed frame the boat is read at."""
        t, i, yol = f - self.t0, 0, 0.0
        while i < len(self.s) - 1 and t > self.s[i]:
            t -= self.s[i]
            yol += (self.dunya(i + 1, fk) - self.dunya(i, fk)).xy.length
            i += 1
        x = min(1.0, max(0.0, t / self.s[i]))
        a, b = self.dunya(i, fk), self.dunya(i + 1, fk)
        p = a.lerp(b, x)
        if i == self.adim:                                 # one long stride, a lift over the gunwale
            p.z = a.z + (b.z - a.z) * _yumusak(0.30, 0.92, x) + 0.11 * math.sin(math.pi * x)
        d = (b - a).xy
        return p, math.atan2(d.x, -d.y), yol + x * d.length


def yurut(arm, yur, yol, f, TKw, hz, bas=None, son=None):
    """Pose arm at frame f along yol. bas / son: (pose, boat-local matrix) to leave from / arrive in.
    Returns the weights of the two resting poses."""
    p, _, gidilen = yol.an(f, f)
    aci = _aci(yol.an(f - 6, f)[1], yol.an(f + 6, f)[1], 0.5)
    P, dz = yur.poz(gidilen)
    gov = p + Vector((0, 0, dz))
    wb = 1.0 - _yumusak(yol.t0 - 0.35 * hz, yol.t0 + 0.45 * hz, f) if bas else 0.0
    ws = _yumusak(yol.t1 - 0.35 * hz, yol.t1 + 0.75 * hz, f) if son else 0.0
    for dinlenme, w in ((bas, wb), (son, ws)):
        if dinlenme and w > 0.0:
            M = TKw[f] @ dinlenme[1]
            P = _karistir(arm, P, dinlenme[0], w)
            gov = gov.lerp(M.translation, w)
            aci = _aci(aci, M.to_euler().z, w)
    yerel = TKw[f].inverted() @ (Matrix.Translation(gov) @ Matrix.Rotation(aci, 4, "Z"))
    for dinlenme, w in ((bas, wb), (son, ws)):
        if dinlenme and w >= 0.999:
            yerel, P = dinlenme[1], dinlenme[0]
    arm.rotation_mode = "XYZ"
    arm.location = yerel.translation
    arm.rotation_euler = yerel.to_euler("XYZ")
    arm.keyframe_insert("location", frame=f)
    arm.keyframe_insert("rotation_euler", frame=f)
    _yaz(arm, P, f)
    return wb, ws


def gecis(ctx, tur, kare, hz):
    """Key binis (tur "binis") or inis. Call after murettebat.canlandir keyed the crew in "dumen":
    Yusuf at the tiller, Latif at the mast. inis is the same walk run the other way."""
    EKIP, TK, sc = ctx["EKIP"], ctx["TK"], bpy.context.scene
    ya, la = EKIP["yusuf"]["arm"], EKIP["latif"]["arm"]
    H = ctx["hazirlik"]
    inis = tur == "inis"
    mandar = [o for o in bpy.data.objects if o.name.startswith("Mandar")]

    # pass 1: what canlandir already keyed (the aboard poses), frame by frame
    B_y, B_l, TKw = {}, {}, {}
    sc.frame_set(1)
    bpy.context.view_layer.update()
    dumen_yeri, direk_yeri = ya.matrix_basis.copy(), la.matrix_basis.copy()
    for f in range(1, kare + 1):
        sc.frame_set(f)
        bpy.context.view_layer.update()
        B_y[f], B_l[f] = _poz(ya), _poz(la)
        TKw[f] = TK.matrix_world.copy()

    gz = murettebat.guverte_z
    uc = lambda M: M.translation
    # Yusuf: along the quay (starts out of frame) -> its edge where the hull lies closest -> one step down
    # onto the port deck -> aft past the mast and the crate -> the tiller
    n_y = [("kiyi", (-2.50, 10.0, 1.1)), ("kiyi", (-1.72, 15.0, 1.1)), ("tekne", (-0.80, 1.15, gz(1.15))),
           ("tekne", (-0.62, -0.20, gz(-0.20))), ("tekne", (-0.55, -1.45, gz(-1.45))),
           ("tekne", (uc(dumen_yeri).x - 0.25, uc(dumen_yeri).y + 0.15, gz(-2.5)))]
    s_y = [3.5, 0.9, 1.15, 1.05, 0.9]
    # Latif: from the helm forward along the starboard side, past the crate, to the mast
    n_l = [("tekne", (uc(H.latif_yer).x + 0.20, uc(H.latif_yer).y + 0.35, gz(-2.2))), ("tekne", (0.74, -1.45, gz(-1.45))),
           ("tekne", (0.70, -0.15, gz(-0.15))), ("tekne", (uc(direk_yeri).x, uc(direk_yeri).y, gz(uc(direk_yeri).y)))]
    s_l = [0.9, 1.2, 0.9]
    if inis:
        n_y, s_y, n_l, s_l = n_y[::-1], s_y[::-1], n_l[::-1], s_l[::-1]
    T = kare / hz
    if not inis:
        t_y = 0.25 * hz                                    # he sets off the moment the button is pressed
        t_l = t_y + (s_y[0] - 0.4) * hz                    # he gets up as his brother reaches the boat
        t_l = min(t_l, kare - (sum(s_l) + 0.85) * hz)
    else:
        t_y = 1.2 * hz
        t_l = 0.6 * hz
    yol_y = Yol(n_y, s_y, t_y, hz, TKw, adim=1 if not inis else 3)
    yol_l = Yol(n_l, s_l, t_l, hz, TKw)

    yur_y, yur_l = Yurume(ya), Yurume(la)
    defter = H.defter_kur(ctx)
    for f in range(1, kare + 1):
        sc.frame_set(f)
        if not inis:
            yurut(ya, yur_y, yol_y, f, TKw, hz, son=(B_y[f], dumen_yeri))
            wb, ws = yurut(la, yur_l, yol_l, f, TKw, hz, bas=(H.latif, H.latif_yer), son=(B_l[f], direk_yeri))
            gizle(defter, wb < 0.5, f)
            gizle(mandar, ws < 0.7, f)
        else:
            yurut(ya, yur_y, yol_y, f, TKw, hz, bas=(B_y[f], dumen_yeri))
            wb, ws = yurut(la, yur_l, yol_l, f, TKw, hz, bas=(B_l[f], direk_yeri), son=(H.latif, H.latif_yer))
            gizle(defter, ws < 0.5, f)
            gizle(mandar, wb < 0.7, f)

    # the boat dips as weight comes aboard (or lifts as it leaves)
    tn = yol_y.t0 + sum(yol_y.s[:2]) if not inis else yol_y.t0 + sum(yol_y.s[:3])
    z = {}
    for f in range(1, kare + 1):
        sc.frame_set(f); z[f] = TK.location.z
    for f in range(1, kare + 1):
        u = (f - tn) / hz
        darbe = 0.0
        if 0.0 <= u < 1.6:
            darbe = -0.032 * math.sin(math.tau * u * 1.1) * math.exp(-2.4 * u) * (1.0 if not inis else -1.0)
        TK.location.z = z[f] + darbe
        TK.keyframe_insert("location", index=2, frame=f)
    sc.frame_set(1)
    print("LIMAN_GECIS", tur, "kare", kare, "yusuf", round(yol_y.t0), round(yol_y.t1), "latif", round(yol_l.t0), round(yol_l.t1))
