# Sky FPV – Helikopter "Bussard H5" (eigener Entwurf, leichter Turbinen-Heli, 4-Blatt-Rotor)
# Hoch aufgelöster Rumpf aus Superellipsen-Querschnitten, Cockpit mit Sitzen, Instrumentenbrett,
# Mittelkonsole, Overhead-Panel. Bewegliche Teile als eigene Modelle (Rotorkopf, Blatt, gebrochenes Blatt,
# Heckrotor, Cyclic, Collective, Pedal) – der Ursprung ist jeweils der Drehpunkt.
# Ursprung des Rumpfs = Schwerpunkt (liegt unter dem Rotormast).
# Aufruf:  blender -b --factory-startup -P make_heli.py
import math
import os
import sys
import random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh
from mathutils import Vector, Matrix
from _common import reset, material, mtx, bm_box, bm_cyl, bm_uvsphere, bm_tube, Model, MODELS, b2t

OUT = os.path.join(MODELS, 'heli')
SEG = 128          # Punkte je Rumpf-Querschnitt
RINGS = 190        # Querschnitte Kabine


# ----------------------------------------------------------------------------- Kurven-Helfer
def hermite(keys, y, idx):
    """Glatte Interpolation (Catmull-Rom in y) eines Werts aus Stützstellen (y absteigend)."""
    ys = [k[0] for k in keys]
    if y >= ys[0]:
        return keys[0][idx]
    if y <= ys[-1]:
        return keys[-1][idx]
    i = 0
    while not (ys[i] >= y >= ys[i + 1]):
        i += 1
    y0, y1 = ys[i], ys[i + 1]
    v0, v1 = keys[i][idx], keys[i + 1][idx]

    def slope(j):
        a, b = max(j - 1, 0), min(j + 1, len(keys) - 1)
        return (keys[b][idx] - keys[a][idx]) / (ys[b] - ys[a])
    t = (y - y0) / (y1 - y0)
    h = y1 - y0
    m0, m1 = slope(i) * h, slope(i + 1) * h
    t2, t3 = t * t, t * t * t
    return (2 * t3 - 3 * t2 + 1) * v0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * v1 + (t3 - t2) * m1


# Kabine: (y, halbe Breite, Oberkante, Unterkante, Superellipsen-Exponent)
CABIN = [
    (2.66, 0.02, -0.10, -0.20, 2.0),
    (2.60, 0.27, 0.10, -0.42, 2.1),
    (2.46, 0.48, 0.30, -0.56, 2.2),
    (2.20, 0.66, 0.56, -0.67, 2.4),
    (1.85, 0.76, 0.83, -0.73, 2.6),
    (1.40, 0.80, 1.03, -0.75, 2.8),
    (0.90, 0.82, 1.14, -0.76, 3.0),
    (0.00, 0.83, 1.18, -0.76, 3.1),
    (-0.90, 0.81, 1.15, -0.73, 3.0),
    (-1.35, 0.70, 1.08, -0.52, 2.8),
    (-1.70, 0.50, 0.98, -0.06, 2.5),
    (-2.00, 0.32, 0.88, 0.32, 2.2),
    (-2.14, 0.10, 0.72, 0.52, 2.0),
]


def section_pt(keys, y, a, inset=0.0, tumble=0.1):
    w = hermite(keys, y, 1) - inset
    zt = hermite(keys, y, 2) - inset
    zb = hermite(keys, y, 3) + inset
    n = hermite(keys, y, 4)
    zm, hh = (zt + zb) / 2, (zt - zb) / 2
    c, s = math.cos(a), math.sin(a)
    x = w * math.copysign(abs(c) ** (2 / n), c)
    z = zm + hh * math.copysign(abs(s) ** (2 / n), s)
    x *= 1 - tumble * max(0.0, s) ** 2      # Einzug oben (Tumblehome)
    return Vector((x, y, z))


def surf_x(keys, y, z):
    """x der Außenhaut (rechts) bei gegebenem y, z."""
    best, bx = 9, 0
    for k in range(200):
        a = -math.pi / 2 + math.pi * k / 199
        p = section_pt(keys, y, a)
        if abs(p.z - z) < best:
            best, bx = abs(p.z - z), p.x
    return bx


class QuadSink:
    """Sammelt Vierecke je Material (Rumpf-Haut mit Fenstern/Streifen aus einem Gitter)."""

    def __init__(self):
        self.bms = {}

    def quad(self, mat, pts):
        bm = self.bms.setdefault(mat, bmesh.new())
        vs = [bm.verts.new(p) for p in pts]
        try:
            bm.faces.new(vs)
        except ValueError:
            pass

    def flush(self, model):
        for mat, bm in self.bms.items():
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
            model.add(bm, mat)
        self.bms = {}


SEAM_ROWS = {}


def cabin_mat(c, y, a, j):
    """Material aus Ring (y) und Winkel (a) -> Grenzen folgen dem Gitter, keine Treppenkanten."""
    v, h = math.sin(a), abs(math.cos(a))
    if 1.02 < y < 2.56 and v > -0.05 and h > 0.022:
        return 'H_Glass'                                     # Frontscheibe mit Mittelsteg
    if 1.95 < y < 2.5 and -0.8 < v < -0.3 and h > 0.16:
        return 'H_Glass'                                     # Kinnfenster
    if h > 0.3 and -0.05 < v < 0.62 and (0.14 < y < 0.92 or -0.92 < y < -0.12):
        return 'H_Glass'                                     # Seitenfenster in den Türen
    if h > 0.3 and -0.86 < v < 0.74 and any(abs(y - y0) < 0.013 for y0 in (1.0, 0.03, -1.0)):
        return 'H_Seam'
    if h > 0.3 and -1.0 < y < 1.0 and j in SEAM_ROWS:
        return 'H_Seam'
    if v < -0.9 and y < 2.3:
        return 'H_Belly'
    if h > 0.3 and -0.72 < v < -0.55 and y < 2.0:
        return 'H_Stripe'
    return 'H_Paint'


def build_cabin(m):
    sink = QuadSink()
    y0, y1 = CABIN[0][0], CABIN[-1][0]
    ys = []
    for i in range(RINGS):
        u = i / (RINGS - 1)
        s = 0.55 * u + 0.45 * (1 - math.cos(math.pi * u)) / 2
        ys.append(y0 + (y1 - y0) * s)
    angs = [-math.pi / 2 + 2 * math.pi * j / SEG for j in range(SEG)]
    outer = [[section_pt(CABIN, y, a) for a in angs] for y in ys]
    vc = [math.sin(a + math.pi / SEG) for a in angs]
    for v0 in (0.74, -0.86):
        for side in (1, -1):
            js = [j for j in range(SEG) if math.cos(angs[j] + math.pi / SEG) * side > 0.3]
            SEAM_ROWS[min(js, key=lambda j: abs(vc[j] - v0))] = 1
    inner = [[section_pt(CABIN, y, a, inset=0.035) for a in angs] for y in ys]
    for i in range(RINGS - 1):
        for j in range(SEG):
            k = (j + 1) % SEG
            q = [outer[i][j], outer[i + 1][j], outer[i + 1][k], outer[i][k]]
            c = (q[0] + q[1] + q[2] + q[3]) / 4
            mat = cabin_mat(c, (ys[i] + ys[i + 1]) / 2, angs[j] + math.pi / SEG, j)
            sink.quad(mat, q)
            if mat != 'H_Glass' and ys[i] < 2.5:
                qi = [inner[i][j], inner[i][k], inner[i + 1][k], inner[i + 1][j]]
                sink.quad('H_Interior', qi)
            elif mat == 'H_Glass':
                # Scheibenrahmen innen nicht nötig – Glas ist doppelseitig
                pass
    # Kappen (Nase / hinten)
    for ring, tip, flip in ((outer[0], Vector((0, y0 + 0.012, -0.15)), False), (outer[-1], Vector((0, y1 - 0.02, 0.62)), True)):
        for j in range(SEG):
            k = (j + 1) % SEG
            tri = [ring[j], ring[k], tip] if flip else [ring[k], ring[j], tip]
            bm = sink.bms.setdefault('H_Paint', bmesh.new())
            vs = [bm.verts.new(p) for p in tri]
            bm.faces.new(vs)
    sink.flush(m)


def loft_generic(m, mat, keys, y_from, y_to, rings, segs=64, tumble=0.0, cap=True):
    bm = bmesh.new()
    angs = [-math.pi / 2 + 2 * math.pi * j / segs for j in range(segs)]
    rs = []
    for i in range(rings):
        y = y_from + (y_to - y_from) * i / (rings - 1)
        rs.append([bm.verts.new(section_pt(keys, y, a, tumble=tumble)) for a in angs])
    for a, b in zip(rs, rs[1:]):
        for j in range(segs):
            k = (j + 1) % segs
            bm.faces.new((a[j], b[j], b[k], a[k]))
    if cap:
        bm.faces.new(list(reversed(rs[0])))
        bm.faces.new(rs[-1])
    bm.normal_update()
    m.add(bm, mat)


def sweep(pts, radii, segs=24, caps=True):
    bm = bmesh.new()
    pts = [Vector(p) for p in pts]
    rings = []
    u = None
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        ref = u if u is not None else (Vector((1, 0, 0)) if abs(t.x) < 0.9 else Vector((0, 1, 0)))
        u = (ref - t * ref.dot(t)).normalized()
        v = t.cross(u)
        r = radii[i]
        rings.append([bm.verts.new(p + u * (r * math.cos(a)) + v * (r * math.sin(a)))
                      for a in [2 * math.pi * k / segs for k in range(segs)]])
    for a, b in zip(rings, rings[1:]):
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((a[i], a[j], b[j], b[i]))
    if caps:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    bm.normal_update()
    return bm


def smooth_path(ctrl, n):
    """Catmull-Rom-Pfad durch Kontrollpunkte."""
    c = [Vector(p) for p in ctrl]
    c = [c[0] * 2 - c[1]] + c + [c[-1] * 2 - c[-2]]
    out = []
    for i in range(1, len(c) - 2):
        for s in range(n):
            t = s / n
            p0, p1, p2, p3 = c[i - 1], c[i], c[i + 1], c[i + 2]
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(c[-2])
    return out


def naca(t, n=20):
    """Symmetrisches Profil (geschlossen), x 0..1 (Nase -> Hinterkante), Punkte im Uhrzeigersinn."""
    xs = [(1 - math.cos(math.pi * i / n)) / 2 for i in range(n + 1)]

    def yt(x):
        return 5 * t * (0.2969 * math.sqrt(x) - 0.1260 * x - 0.3516 * x ** 2 + 0.2843 * x ** 3 - 0.1036 * x ** 4)
    up = [(x, yt(x)) for x in xs]
    lo = [(x, -yt(x)) for x in reversed(xs[1:-1])]
    return up + lo


def wing(span_pts, chords, thick, twist=None, chord_dir=(0, 1, 0), thick_dir=(0, 0, 1), le=0.25, n=18):
    """Flügel/Blatt: Profil-Loft entlang span_pts. chord_dir zeigt zur Vorderkante."""
    bm = bmesh.new()
    cd, td = Vector(chord_dir).normalized(), Vector(thick_dir).normalized()
    rings = []
    for i, p in enumerate(span_pts):
        prof = naca(thick[i] if hasattr(thick, '__len__') else thick, n)
        tw = twist[i] if twist else 0.0
        sd = (Vector(span_pts[min(i + 1, len(span_pts) - 1)]) - Vector(span_pts[max(i - 1, 0)])).normalized()
        rot = Matrix.Rotation(tw, 3, sd)
        c, tdd = rot @ cd, rot @ td
        ring = []
        for x, y in prof:
            ring.append(bm.verts.new(Vector(p) + c * (chords[i] * (le - x)) + tdd * (chords[i] * y)))
        rings.append(ring)
    k = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(k):
            j = (i + 1) % k
            bm.faces.new((a[i], b[i], b[j], a[j]))
    bm.faces.new(rings[0])
    bm.faces.new(list(reversed(rings[-1])))
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def mats():
    material('H_Paint', '#eceef0', 0.28, 0.0)
    material('H_Stripe', '#ff6a1a', 0.32)
    material('H_Belly', '#383b40', 0.45)
    material('H_Seam', '#16171a', 0.8)
    material('H_Glass', '#24333b', 0.04, 0.2)
    material('H_Interior', '#2e3034', 0.92)
    material('H_Seat', '#3a332e', 0.62)
    material('H_SeatCloth', '#24262a', 0.95)
    material('H_Panel', '#1c1e21', 0.72)
    material('H_Screen', '#07090c', 0.18)
    material('H_Metal', '#a4a8ae', 0.32, 0.85)
    material('H_DarkMetal', '#2e3034', 0.42, 0.6)
    material('H_Rubber', '#121314', 0.9)
    material('H_Blade', '#2b2d31', 0.42)
    material('H_BladeTip', '#ff6a1a', 0.38)
    material('H_Grille', '#0d0e0f', 0.7, 0.3)
    material('H_Knob', '#cfd2d6', 0.4)
    material('H_Yellow', '#f2c230', 0.45)
    material('H_LightRed', '#ff2020', 0.3, emit='#ff2020', emit_strength=4)
    material('H_LightGreen', '#20ff50', 0.3, emit='#20ff50', emit_strength=4)
    material('H_LightWhite', '#ffffff', 0.2, emit='#ffffff', emit_strength=5)
    material('H_Skid', '#b9bdc3', 0.32, 0.7)


# ----------------------------------------------------------------------------- Rumpf + Innenraum
HUB_Z = 2.16
TR = Vector((-0.33, -6.62, 1.45))      # Heckrotor-Nabe
EYE = Vector((0.38, 0.33, 0.6))        # Augpunkt Pilot (rechter Sitz)
CYC = Vector((0.38, 0.98, -0.6))       # Cyclic-Drehpunkt
COL = Vector((0.1, 0.12, -0.48))       # Collective-Gelenk
PED = [Vector((0.24, 1.78, -0.62)), Vector((0.52, 1.78, -0.62))]


def build_body():
    m = Model('heli_body')
    build_cabin(m)

    # Triebwerksverkleidung
    cowl = [(0.62, 0.05, 1.12, 1.00, 2.2), (0.5, 0.36, 1.42, 1.00, 2.6), (0.2, 0.48, 1.56, 1.00, 3.0),
            (-0.6, 0.5, 1.6, 1.00, 3.0), (-1.3, 0.44, 1.52, 0.98, 2.8), (-1.8, 0.3, 1.32, 0.92, 2.4), (-2.05, 0.12, 1.12, 0.92, 2.0)]
    loft_generic(m, 'H_Paint', cowl, 0.62, -2.05, 70, 72, tumble=0.18)
    for sx in (1, -1):
        m.add(bm_box(0.03, 0.42, 0.2, 0.015), 'H_Grille', mtx((sx * 0.47, -0.15, 1.35)))
        for k in range(6):
            m.add(bm_box(0.034, 0.4, 0.012, 0.004), 'H_DarkMetal', mtx((sx * 0.47, -0.15, 1.27 + k * 0.032)))
        m.add(bm_box(0.012, 0.9, 0.012, 0.004), 'H_Seam', mtx((sx * 0.42, -0.85, 1.45)))       # Wartungsklappe
    ex = sweep([(0.18, -1.55, 1.3), (0.26, -1.75, 1.36), (0.34, -1.95, 1.48)], [0.085, 0.095, 0.105], 28, caps=False)
    m.add(ex, 'H_DarkMetal')
    m.add(bm_tube(0.088, 0.105, 0.04, 28), 'H_Metal', mtx((0.34, -1.95, 1.48), (60, 0, -25)))
    # Mast + Taumelscheibe
    m.add(bm_cyl(0.2, 0.18, 40, r2=0.14), 'H_Paint', mtx((0, 0.0, 1.62)))
    m.add(bm_cyl(0.075, 0.5, 32), 'H_Metal', mtx((0, 0.0, 1.9)))
    m.add(bm_cyl(0.27, 0.035, 48), 'H_DarkMetal', mtx((0, 0, 1.86)))
    m.add(bm_cyl(0.24, 0.03, 48), 'H_Metal', mtx((0, 0, 1.9)))
    for a in range(3):
        an = math.radians(a * 120 + 30)
        m.add(sweep([(math.cos(an) * 0.22, math.sin(an) * 0.22, 1.66), (math.cos(an) * 0.24, math.sin(an) * 0.24, 1.84)], [0.014, 0.014], 10), 'H_Metal')
    # Antikollisionslicht, GPS, Antennen
    m.add(bm_uvsphere(0.05, 20, 10), 'H_LightRed', mtx((0, -1.35, 1.56), scale=(1, 1, 0.7)))
    m.add(bm_cyl(0.05, 0.03, 20), 'H_DarkMetal', mtx((0, -1.35, 1.53)))
    m.add(bm_uvsphere(0.06, 20, 10), 'H_Paint', mtx((0, -1.0, 1.6), scale=(1, 1.3, 0.4)))
    m.add(sweep([(0, 0.5, -0.77), (0, 0.38, -1.02)], [0.008, 0.004], 8), 'H_DarkMetal')
    m.add(sweep([(0, -0.9, 1.15), (0, -1.15, 1.42)], [0.01, 0.005], 8), 'H_DarkMetal')
    # Pitotrohre, Scheibenwischer, Landescheinwerfer
    for sx in (1, -1):
        m.add(sweep([(sx * 0.2, 2.42, 0.33), (sx * 0.2, 2.62, 0.36)], [0.012, 0.01], 10), 'H_Metal')
    m.add(bm_cyl(0.07, 0.03, 24), 'H_LightWhite', mtx((0.0, 2.42, -0.56), (60, 0, 0)))
    m.add(bm_tube(0.07, 0.085, 0.04, 24), 'H_DarkMetal', mtx((0.0, 2.42, -0.56), (60, 0, 0)))
    # Türgriffe + Scharniere
    for sx in (1, -1):
        for y in (0.5, -0.45):
            x = surf_x(CABIN, y, -0.05) * sx
            m.add(bm_box(0.025, 0.14, 0.025, 0.01), 'H_Metal', mtx((x + sx * 0.012, y, -0.05)))
        for z in (0.75, -0.3):
            x = surf_x(CABIN, 1.0, z) * sx
            m.add(bm_cyl(0.015, 0.06, 12), 'H_DarkMetal', mtx((x, 0.99, z)))
        # Rückspiegel / Stufe
        x = surf_x(CABIN, 1.5, 0.2) * sx
        m.add(sweep([(x, 1.5, 0.2), (x + sx * 0.2, 1.62, 0.25)], [0.01, 0.01], 8), 'H_DarkMetal')
        m.add(bm_box(0.02, 0.14, 0.1, 0.01), 'H_Panel', mtx((x + sx * 0.21, 1.62, 0.27)))

    # Kufen
    for sx in (1, -1):
        X = sx * 1.06
        path = smooth_path([(X, -1.45, -1.22), (X, 0.0, -1.22), (X, 1.25, -1.22), (X, 1.58, -1.15), (X, 1.72, -0.98)], 10)
        m.add(sweep(path, [0.045] * len(path), 24), 'H_Skid')
        m.add(bm_box(0.06, 0.4, 0.035, 0.01), 'H_Rubber', mtx((X, 0.35, -1.27)))
    for Y in (0.9, -0.78):
        path = smooth_path([(1.06, Y, -1.22), (1.0, Y, -1.02), (0.78, Y, -0.82), (0.4, Y, -0.76), (0.0, Y, -0.75),
                            (-0.4, Y, -0.76), (-0.78, Y, -0.82), (-1.0, Y, -1.02), (-1.06, Y, -1.22)], 8)
        m.add(sweep(path, [0.05] * len(path), 24), 'H_Skid')
        for sx in (1, -1):
            m.add(bm_box(0.24, 0.1, 0.025, 0.008), 'H_DarkMetal', mtx((sx * 0.92, Y + 0.12, -0.93)))      # Trittstufe
            m.add(bm_cyl(0.075, 0.06, 20), 'H_Belly', mtx((sx * 0.5, Y, -0.74)))

    # Heckausleger
    boom = smooth_path([(0, -1.35, 0.6), (0, -3.0, 0.72), (0, -5.0, 0.84), (0, -6.62, 0.96)], 14)
    rr = [0.33 - 0.2 * i / (len(boom) - 1) for i in range(len(boom))]
    m.add(sweep(boom, rr, 56), 'H_Paint')
    m.add(sweep([b + Vector((0, 0, r * 0.95)) for b, r in zip(boom, rr)], [0.045] * len(boom), 16), 'H_Paint')   # Wellenabdeckung
    m.add(sweep([b + Vector((0, 0, 0)) for b, r in zip(boom[6:30], rr[6:30])], [r + 0.004 for r in rr[6:30]], 56, caps=False), 'H_Paint')
    # oranger Ring am Ausleger
    for i0 in (18, 21):
        m.add(sweep(boom[i0:i0 + 2], [rr[i0] + 0.006, rr[i0 + 1] + 0.006], 56), 'H_Stripe')

    # Höhenleitwerk mit Endscheiben (+ Positionslichter)
    span = [(x, -5.25 - abs(x) * 0.05, 0.86) for x in [i / 20 * 2.2 - 1.1 for i in range(21)]]
    m.add(wing(span, [0.42 - abs(p[0]) * 0.07 for p in span], 0.13, chord_dir=(0, 1, 0), thick_dir=(0, 0, 1)), 'H_Paint')
    for sx in (1, -1):
        ep = [(sx * 1.1, -5.32, z) for z in [0.72 + i * 0.04 for i in range(8)]]
        m.add(wing(ep, [0.4] * 8, 0.1, chord_dir=(0, 1, 0), thick_dir=(1, 0, 0)), 'H_Paint')
        m.add(bm_uvsphere(0.022, 12, 8), 'H_LightGreen' if sx > 0 else 'H_LightRed', mtx((sx * 1.12, -5.12, 0.86)))
    # Seitenleitwerk + Bauchflosse + Hecksporn
    fin = [Vector((0, -6.25 - 0.55 * t, 0.95 + 1.1 * t)) for t in [i / 16 for i in range(17)]]
    m.add(wing(fin, [0.85 - 0.38 * i / 16 for i in range(17)], 0.12, chord_dir=(0, 1, 0), thick_dir=(1, 0, 0)), 'H_Paint')
    m.add(wing(fin[13:], [0.85 - 0.38 * i / 16 for i in range(13, 17)], 0.125, chord_dir=(0, 1, 0), thick_dir=(1, 0, 0)), 'H_Stripe')
    vf = [Vector((0, -6.45 - 0.2 * t, 0.9 - 0.62 * t)) for t in [i / 8 for i in range(9)]]
    m.add(wing(vf, [0.55 - 0.2 * i / 8 for i in range(9)], 0.12, chord_dir=(0, 1, 0), thick_dir=(1, 0, 0)), 'H_Paint')
    m.add(sweep(smooth_path([(0, -6.55, 0.32), (0, -6.85, 0.24), (0, -7.0, 0.3)], 6), [0.022] * 13, 12), 'H_Skid')
    m.add(bm_uvsphere(0.03, 14, 8), 'H_LightWhite', mtx((0, -7.08, 1.98)))
    # Heckrotor-Getriebe
    m.add(bm_cyl(0.09, 0.2, 32, r2=0.07), 'H_DarkMetal', mtx((TR.x + 0.2, TR.y, TR.z), (0, 90, 0)))

    # ---------------- Innenraum
    m.add(bm_box(1.5, 3.1, 0.04, 0.01), 'H_Interior', mtx((0, 0.3, -0.64)))
    for sx in (1, -1):
        X = sx * 0.38
        m.add(bm_box(0.5, 0.5, 0.11, 0.04, 3), 'H_Seat', mtx((X, 0.42, -0.24), (4, 0, 0)))
        m.add(bm_box(0.5, 0.12, 0.72, 0.045, 3), 'H_Seat', mtx((X, 0.12, 0.13), (-14, 0, 0)))
        m.add(bm_box(0.3, 0.1, 0.18, 0.04, 3), 'H_Seat', mtx((X, 0.04, 0.6), (-14, 0, 0)))
        m.add(bm_box(0.44, 0.04, 0.3, 0.015), 'H_SeatCloth', mtx((X, 0.19, 0.12), (-14, 0, 0)))
        m.add(bm_box(0.4, 0.42, 0.42, 0.02), 'H_DarkMetal', mtx((X, 0.42, -0.45)))
        for bx in (-0.13, 0.13):        # Gurte
            m.add(bm_box(0.05, 0.01, 0.55, 0.003), 'H_Yellow' if bx < 0 else 'H_SeatCloth', mtx((X + bx, 0.2, 0.15), (-14, 0, bx * 60)))
    m.add(bm_box(1.42, 0.5, 0.12, 0.04, 3), 'H_Seat', mtx((0, -0.62, -0.2)))
    m.add(bm_box(1.42, 0.12, 0.7, 0.045, 3), 'H_Seat', mtx((0, -0.95, 0.18), (-10, 0, 0)))
    m.add(bm_box(1.4, 0.5, 0.38, 0.02), 'H_Interior', mtx((0, -0.62, -0.46)))
    # Instrumentenbrett (zum Piloten geneigt) + Blendschutz
    P = Vector((0, 1.34, -0.02))
    PR = Matrix.Rotation(math.radians(-18), 4, 'X')
    m.add(bm_box(1.3, 0.07, 0.44, 0.03, 3), 'H_Panel', Matrix.Translation(P) @ PR)
    m.add(bm_box(1.36, 0.42, 0.05, 0.03, 3), 'H_Panel', mtx((0, 1.5, 0.24), (-6, 0, 0)))
    screens = []
    for sx, w, h in ((0.4, 0.24, 0.19), (0.0, 0.24, 0.19), (-0.4, 0.24, 0.19)):
        loc = Vector((sx, -0.04, 0.03))
        m.add(bm_box(w + 0.03, 0.02, h + 0.03, 0.008), 'H_DarkMetal', Matrix.Translation(P) @ PR @ mtx(loc))
        m.add(bm_box(w, 0.01, h, 0.004), 'H_Screen', Matrix.Translation(P) @ PR @ mtx(loc + Vector((0, -0.008, 0))))
        for k in range(6):          # Softkeys
            m.add(bm_box(0.022, 0.012, 0.014, 0.004), 'H_Knob', Matrix.Translation(P) @ PR @ mtx(loc + Vector((-w / 2 + 0.03 + k * (w - 0.06) / 5, -0.006, -h / 2 - 0.03))))
        c = P + (PR @ (loc + Vector((0, -0.0145, 0))))
        nrm = (PR @ Vector((0, -1, 0))).normalized()
        up = (PR @ Vector((0, 0, 1))).normalized()
        screens.append({'c': b2t(c), 'n': b2t(nrm), 'u': b2t(up), 'w': w, 'h': h})
    # Analoge Reserve-Instrumente + Schalterleiste
    for sx in (0.62, 0.2, -0.2):
        loc = Vector((sx, -0.04, 0.17 if abs(sx) < 0.5 else -0.1))
        m.add(bm_cyl(0.042, 0.02, 32), 'H_DarkMetal', Matrix.Translation(P) @ PR @ mtx(loc, (90, 0, 0)))
        m.add(bm_cyl(0.034, 0.022, 32), 'H_Screen', Matrix.Translation(P) @ PR @ mtx(loc, (90, 0, 0)))
        m.add(bm_box(0.004, 0.003, 0.028, 0.0), 'H_Knob', Matrix.Translation(P) @ PR @ mtx(loc + Vector((0, -0.013, 0.008)), (0, 30, 0)))
    for k in range(10):
        m.add(bm_cyl(0.005, 0.03, 8), 'H_Knob', Matrix.Translation(P) @ PR @ mtx(Vector((-0.45 + k * 0.1, -0.05, -0.17)), (90, 0, 0)))
    # Mittelkonsole (Pedestal) mit Funk-/Navi-Geräten
    m.add(bm_box(0.26, 0.42, 0.5, 0.02), 'H_Panel', mtx((0, 1.12, -0.38), (-25, 0, 0)))
    for k in range(4):
        m.add(bm_box(0.22, 0.02, 0.07, 0.006), 'H_Screen', mtx((0, 1.02 + k * 0.045, -0.2 - k * 0.1), (-25, 0, 0)))
        for kx in (-0.08, 0.08):
            m.add(bm_cyl(0.012, 0.02, 12), 'H_Knob', mtx((kx, 1.0 + k * 0.045, -0.2 - k * 0.1), (65, 0, 0)))
    # Overhead-Konsole
    m.add(bm_box(0.3, 0.6, 0.07, 0.02), 'H_Panel', mtx((0, 0.5, 1.07)))
    for k in range(8):
        m.add(bm_box(0.008, 0.01, 0.03, 0.002), 'H_Knob', mtx((-0.1 + (k % 4) * 0.066, 0.35 + (k // 4) * 0.25, 1.03), (20, 0, 0)))
    # Pedalführung, Kopfhörer-Haken, Feuerlöscher
    for p in PED:
        m.add(bm_box(0.12, 0.3, 0.03, 0.01), 'H_DarkMetal', mtx((p.x, p.y - 0.05, -0.62)))
    m.add(bm_cyl(0.045, 0.32, 20), 'H_LightRed', mtx((-0.62, 0.7, -0.45), (0, 0, 0)))
    m.add(bm_cyl(0.035, 0.06, 16), 'H_DarkMetal', mtx((-0.62, 0.7, -0.27)))

    meta = {
        'hub': b2t(Vector((0, 0, HUB_Z))), 'tr': b2t(TR), 'eye': b2t(EYE), 'cyclic': b2t(CYC), 'collective': b2t(COL),
        'pedals': [b2t(p) for p in PED], 'screens': screens, 'R': 5.1, 'trR': 0.8,
    }
    m.export(OUT, angle=40, extra=meta)


# ----------------------------------------------------------------------------- Rotorkopf
def build_hub():
    m = Model('heli_hub')
    m.add(bm_cyl(0.3, 0.12, 48), 'H_DarkMetal')
    m.add(bm_uvsphere(0.14, 32, 12), 'H_Metal', mtx((0, 0, 0.08), scale=(1, 1, 0.5)))
    for k in range(4):
        a = k * 90
        R = Matrix.Rotation(math.radians(a), 4, 'Z')
        m.add(bm_box(0.4, 0.16, 0.08, 0.02), 'H_DarkMetal', R @ mtx((0.38, 0, 0)))
        m.add(bm_cyl(0.065, 0.32, 32), 'H_Metal', R @ mtx((0.55, 0, 0), (0, 90, 0)))           # Blattgriff
        m.add(bm_box(0.14, 0.04, 0.03, 0.01), 'H_DarkMetal', R @ mtx((0.5, 0.09, -0.04)))       # Steuerhorn
        m.add(sweep([R @ Vector((0.46, 0.11, -0.05)), R @ Vector((0.24, 0.17, -0.3))], [0.012, 0.012], 10), 'H_Metal')   # Steuerstange
        m.add(bm_cyl(0.03, 0.05, 16), 'H_DarkMetal', R @ mtx((0.25, 0, 0.07)))                  # Dämpfer
    m.export(OUT, angle=40)


def blade_geo(r0, r1, n, broken=False):
    R = 5.1
    rs = [r0 + (r1 - r0) * i / n for i in range(n + 1)]
    pts = [(r, 0, 0) for r in rs]
    chords = []
    for r in rs:
        c = 0.28
        if r < 0.85:
            c = 0.16 + 0.12 * (r - r0) / (0.85 - r0)
        if not broken and r > R - 0.12:
            c *= 1 - 0.55 * ((r - (R - 0.12)) / 0.12) ** 2      # Blattspitze
        chords.append(c)
    thick = [0.2 if r < 0.8 else 0.12 for r in rs]
    tw = [math.radians(4.0 - 8.0 * (r / R)) for r in rs]
    return pts, chords, thick, tw


def build_blades():
    m = Model('heli_blade')
    pts, ch, th, tw = blade_geo(0.62, 4.72, 150)
    m.add(wing(pts, ch, th, tw, chord_dir=(0, 1, 0), thick_dir=(0, 0, 1), n=22), 'H_Blade')
    pts, ch, th, tw = blade_geo(4.72, 5.1, 24)
    m.add(wing(pts, ch, th, tw, chord_dir=(0, 1, 0), thick_dir=(0, 0, 1), n=22), 'H_BladeTip')
    m.add(bm_cyl(0.05, 0.12, 24), 'H_Metal', mtx((0.62, 0, 0), (0, 90, 0)))
    m.add(bm_box(0.6, 0.02, 0.012, 0.004), 'H_Metal', mtx((1.2, 0.1, 0)))      # Trimmplatte / Erosionsschutz
    m.export(OUT, angle=35)

    random.seed(7)
    m = Model('heli_blade_broken')
    pts, ch, th, tw = blade_geo(0.62, 2.3, 60, broken=True)
    bm = wing(pts, ch, th, tw, chord_dir=(0, 1, 0), thick_dir=(0, 0, 1), n=22)
    for v in bm.verts:                       # zersplitterte Bruchkante
        if v.co.x > 2.12:
            v.co.x += random.uniform(-0.18, 0.22)
            v.co.z += random.uniform(-0.02, 0.02)
    m.add(bm, 'H_Blade')
    for k in range(7):
        y = random.uniform(-0.1, 0.06)
        L = random.uniform(0.12, 0.35)
        m.add(bm_box(L, 0.012, 0.008), 'H_Yellow' if k % 3 == 0 else 'H_Blade', mtx((2.3 + L / 2 - 0.05, y, random.uniform(-0.01, 0.01)), (0, random.uniform(-15, 15), random.uniform(-20, 20))))
    m.add(bm_cyl(0.05, 0.12, 24), 'H_Metal', mtx((0.62, 0, 0), (0, 90, 0)))
    m.export(OUT, angle=35)


def build_tail_rotor():
    m = Model('heli_tailrotor')
    m.add(bm_cyl(0.07, 0.1, 24), 'H_DarkMetal', mtx((0, 0, 0), (0, 90, 0)))
    m.add(bm_uvsphere(0.05, 16, 8), 'H_Metal', mtx((-0.06, 0, 0)))
    for sz in (1, -1):
        span = [(0, 0, sz * (0.08 + 0.72 * i / 30)) for i in range(31)]
        ch = [0.14 if abs(p[2]) < 0.7 else 0.14 * (1 - ((abs(p[2]) - 0.7) / 0.1) ** 2 * 0.4) for p in span]
        cd = (0, sz, 0)
        m.add(wing(span, ch, 0.11, [math.radians(8)] * 31, chord_dir=cd, thick_dir=(1, 0, 0), n=14), 'H_Blade')
        tip = [(0, 0, sz * (0.68 + 0.12 * i / 6)) for i in range(7)]
        m.add(wing(tip, ch[-7:], 0.115, [math.radians(8)] * 7, chord_dir=cd, thick_dir=(1, 0, 0), n=14), 'H_BladeTip')
    m.export(OUT, angle=35)


# ----------------------------------------------------------------------------- Steuerorgane
def build_controls():
    m = Model('heli_cyclic')
    m.add(bm_cyl(0.07, 0.14, 24, r2=0.025), 'H_Rubber', mtx((0, 0, 0.07)))               # Faltenbalg
    for k in range(4):
        m.add(bm_tube(0.03 + (3 - k) * 0.01, 0.04 + (3 - k) * 0.01, 0.015, 24), 'H_Rubber', mtx((0, 0, 0.02 + k * 0.032)))
    path = smooth_path([(0, 0, 0.0), (0, -0.02, 0.3), (0, -0.1, 0.52), (0, -0.16, 0.6)], 8)
    m.add(sweep(path, [0.016] * len(path), 18), 'H_DarkMetal')
    g = Vector((0, -0.17, 0.66))
    m.add(bm_cyl(0.026, 0.13, 24, r2=0.03), 'H_Rubber', mtx(g, (-20, 0, 0)))
    m.add(bm_uvsphere(0.034, 24, 12), 'H_Panel', mtx(g + Vector((0, 0.02, 0.07)), scale=(1, 1.2, 0.8)))
    m.add(bm_cyl(0.008, 0.012, 12), 'H_Knob', mtx(g + Vector((0, 0.01, 0.1))))              # Trimm-Hut
    m.add(bm_box(0.012, 0.025, 0.03, 0.004), 'H_LightRed', mtx(g + Vector((0, 0.04, 0.02))))     # Trigger
    m.add(bm_cyl(0.006, 0.01, 12), 'H_Yellow', mtx(g + Vector((0.025, 0.0, 0.08)), (0, 90, 0)))
    m.export(OUT, angle=40)

    m = Model('heli_collective')
    path = smooth_path([(0, 0, 0), (0, 0.3, 0.05), (0, 0.55, 0.12)], 8)
    m.add(sweep(path, [0.02] * len(path), 18), 'H_DarkMetal')
    m.add(bm_cyl(0.05, 0.08, 20), 'H_DarkMetal', mtx((0, 0, 0), (0, 90, 0)))
    m.add(bm_cyl(0.028, 0.16, 24), 'H_Rubber', mtx((0, 0.6, 0.135), (-80, 0, 0)))          # Drehgriff
    m.add(bm_box(0.07, 0.09, 0.05, 0.012), 'H_Panel', mtx((0, 0.71, 0.16), (-10, 0, 0)))     # Schalterkopf
    for k in range(3):
        m.add(bm_cyl(0.006, 0.012, 10), 'H_Knob', mtx((-0.02 + k * 0.02, 0.72, 0.19)))
    m.export(OUT, angle=40)

    m = Model('heli_pedal')
    m.add(bm_box(0.03, 0.03, 0.2, 0.008), 'H_DarkMetal', mtx((0, 0, 0.1), (-20, 0, 0)))
    m.add(bm_box(0.1, 0.035, 0.18, 0.01), 'H_Rubber', mtx((0, 0.05, 0.2), (-25, 0, 0)))
    m.export(OUT, angle=40)


def glove(m, grip, wrist_dir, side=1):
    """Handschuh um einen senkrechten Griff: Handfläche, 4 gekrümmte Finger, Daumen oben."""
    g = Vector(grip)
    m.add(bm_box(0.075, 0.095, 0.1, 0.03, 3), 'P_Glove2', mtx(g + Vector((side * 0.01, -0.035, 0.0))))
    for k in range(4):
        z = 0.03 - k * 0.022
        pts = [g + Vector((side * 0.03, -0.02, z)), g + Vector((side * 0.035, 0.03, z)), g + Vector((0.0, 0.045, z - 0.004)), g + Vector((-side * 0.03, 0.025, z - 0.006))]
        m.add(sweep(pts, [0.0105, 0.0105, 0.0098, 0.009], 10), 'P_Glove2')
    th = [g + Vector((-side * 0.02, -0.04, 0.05)), g + Vector((-side * 0.01, -0.005, 0.075)), g + Vector((0.0, 0.015, 0.085))]
    m.add(sweep(th, [0.012, 0.011, 0.01], 10), 'P_Glove2')
    w = g + Vector(wrist_dir).normalized() * 0.07
    m.add(sweep([g + Vector(wrist_dir).normalized() * 0.03, w], [0.036, 0.034], 16), 'P_Glove2')
    return w


def build_pilot():
    """Pilot im rechten Sitz (für die Cockpit-Ansicht): Beine statisch, Arme hängen an Cyclic/Collective."""
    material('P_Suit', '#59583f', 0.9)
    material('P_Glove2', '#a8875b', 0.75)
    material('P_Boot', '#2e261f', 0.7)
    material('P_Pad', '#3c3b2c', 0.85)
    # Beine (Koordinaten wie mh_body: Ursprung = Schwerpunkt, Pilot bei x = 0.415)
    m = Model('heli_legs')
    for sx in (-1, 1):
        X = 0.415 + sx * 0.1
        hip, knee, ank = Vector((X, 0.66, -0.22)), Vector((X + sx * 0.03, 1.06, -0.1)), Vector((X, 1.24, -0.5))
        m.add(sweep([hip, hip.lerp(knee, 0.5), knee], [0.085, 0.075, 0.06], 20), 'P_Suit')
        m.add(sweep([knee, knee.lerp(ank, 0.5), ank], [0.058, 0.052, 0.042], 20), 'P_Suit')
        m.add(bm_uvsphere(0.066, 20, 10), 'P_Pad', mtx(knee + Vector((0, 0.015, 0.01))))
        m.add(bm_box(0.1, 0.25, 0.09, 0.03, 3), 'P_Boot', mtx(ank + Vector((0, 0.07, -0.06)), (-20, 0, 0)))
        m.add(sweep([Vector((X, 0.58, -0.25)), hip], [0.09, 0.085], 20), 'P_Suit')
    m.export(OUT, angle=50)
    # rechter Arm am Cyclic (Koordinaten des Cyclic-Modells, Griff bei (0,-0.17,0.66))
    m = Model('heli_arm_r')
    w = glove(m, (0, -0.17, 0.64), (0.25, -0.75, -0.45), 1)
    el = w + Vector((0.16, -0.2, -0.1))
    m.add(sweep([w, w.lerp(el, 0.5), el], [0.036, 0.042, 0.048], 18), 'P_Suit')
    m.add(sweep([el, el + Vector((0.06, -0.2, 0.2))], [0.05, 0.055], 18), 'P_Suit')
    m.export(OUT, angle=50)
    # linker Arm am Collective (Drehgriff bei (0,0.6,0.135))
    m = Model('heli_arm_l')
    w = glove(m, (0, 0.6, 0.15), (0.35, -0.8, 0.1), -1)
    el = w + Vector((0.18, -0.22, 0.12))
    m.add(sweep([w, w.lerp(el, 0.5), el], [0.036, 0.042, 0.048], 18), 'P_Suit')
    m.add(sweep([el, el + Vector((0.02, -0.15, 0.25))], [0.05, 0.055], 18), 'P_Suit')
    m.export(OUT, angle=50)


def build():
    reset()
    mats()
    build_controls()
    build_pilot()        # Rumpf/Rotoren kommen jetzt aus convert_heli.py (Nutzer-Modell)


if __name__ == "__main__":
    build()
