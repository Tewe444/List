# Sky FPV – realistischer Heli-Pilot für die Cockpit-Ansicht, aus dem echten Körpermodell (src/koerper_male.glb):
# Kopf entfernt (Kamera sitzt dort), Fliegeroverall/Handschuhe/Stiefel, Sitzhaltung (Hüfte/Knie gebeugt),
# Hände um Cyclic und Collective geschlossen (Finger-Biegung), Arme per Zwei-Gelenk-Pose an die Griffe.
# Rig: Armature (pelvis, R/L upper, fore, hand) mit Gewichten -> im Spiel IK an die Steuerhebel.
# Koordinaten wie mh_body: Ursprung = Heli-Schwerpunkt, +Y = vorne.
import bpy, bmesh, math, os, sys, json
from mathutils import Vector, Matrix, Quaternion
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import material, MODELS, b2t

SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src', 'koerper_male.glb')
OUT = os.path.join(MODELS, 'heli')
SEAT_X, HIP_Y, HIP_Z = 0.415, 0.6, -0.24          # Hüftgelenk-Mitte im Heli
CYC = Vector((0.415, 1.08, -0.58))                 # Cyclic-Drehpunkt (zwischen den Knien)
CYC_TILT = 0.06
COL_S = 0.8                                       # Collective-Skalierung (Lage folgt aus der Reichweite der linken Hand)
PEDALS = {1: Vector((0.515, 1.3, -0.6)), -1: Vector((0.315, 1.3, -0.6))}   # Pedal-Drehpunkte (rechter Sitz)


def ss(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
src = [o for o in bpy.data.objects if o.type == 'MESH'][0]
bm = bmesh.new(); bm.from_mesh(src.data); bm.transform(src.matrix_world)
bm.verts.ensure_lookup_table()
V = [v.co.copy() for v in bm.verts]

# ---- Messpunkte (A-Pose)
band = [p for p in V if 0.88 < p.z < 0.96 and abs(p.x) < 0.15]
hy = sum(p.y for p in band) / len(band)
HIP_R = Vector((0.0, hy, 0.92))
OFF = Vector((SEAT_X, HIP_Y, HIP_Z)) - HIP_R
REC = Matrix.Rotation(math.radians(12), 3, 'X')   # Sitzlehne: Oberkörper 12° zurück


def recl(p, w=1.0):
    return HIP_R + Matrix.Rotation(math.radians(12) * w, 3, 'X') @ (p - HIP_R)


def wrec(z):
    return ss(HIP_R.z - 0.02, HIP_R.z + 0.15, z)
head = [p for p in V if p.z > 1.55]
eye_rest = Vector((0.0, max(p.y for p in head) - 0.045, 1.6))

arms = {}
for sgn in (1, -1):
    # echte Gelenke messen: Schulter fest, Ellbogen/Handgelenk als Querschnitt-Mitte in festem Abstand
    S = Vector((sgn * 0.175, 0.01, 1.415))
    T = max((p for p in V if p.x * sgn > 0.3), key=lambda p: (p - S).length)
    Lt = (T - S).length
    armv = [p for p in V if p.x * sgn > 0.2 and p.z > 0.6]

    def ringc(r, ax):
        pts = [p for p in armv if abs((p - S).length - r) < 0.012 and (p - S).normalized().dot(ax) > 0.9]
        return sum(pts, Vector()) / len(pts)
    ax0 = (T - S).normalized()
    E0 = ringc(0.29, ax0)
    W0 = ringc(Lt - 0.19, ax0)
    d = (T - W0).normalized()
    hand = [p for p in V if (p - W0).dot(d) > -0.01 and p.x * sgn > 0.3]
    c = sum(hand, Vector()) / len(hand)
    # Handflächen-Normale per Hauptachsen (kleinste Varianz), zeigt zum Oberschenkel
    C = Matrix(((0, 0, 0), (0, 0, 0), (0, 0, 0)))
    for p in hand:
        q = p - c
        for i in range(3):
            for j in range(3):
                C[i][j] += q[i] * q[j]
    n = Vector((1, 0, 0))
    for _ in range(40):      # inverse Potenzmethode -> kleinste Eigenrichtung
        try:
            n = (C.inverted() @ n).normalized()
        except ValueError:
            break
    n = (n - d * n.dot(d)).normalized()
    if n.x * sgn > 0:
        n = -n
    arms[sgn] = dict(d=d, T=T, S=S, E=E0, W=W0, K=T - d * 0.095, n=n, a=d.cross(n))
    print('[pilot] joints', sgn, 'S', tuple(S), 'E', tuple(round(x, 3) for x in E0), 'W', tuple(round(x, 3) for x in W0))


def rot_to(frm_f, frm_n, to_f, to_n):
    A = Matrix((frm_f, frm_n, frm_f.cross(frm_n))).transposed()
    B = Matrix((to_f, to_n, to_f.cross(to_n))).transposed()
    return B @ A.transposed()


def ik(S, W, a, b, pole):
    dv = W - S; dd = min(dv.length, a + b - 1e-3); dirv = dv.normalized()
    x = (a * a - b * b + dd * dd) / (2 * dd); h = math.sqrt(max(0.0, a * a - x * x))
    p = (pole - dirv * pole.dot(dirv)).normalized()
    return S + dirv * x + p * h


# ---- Zielposen der Hände (Heli-Koordinaten)
Rcurl = 0.034
Rc = Matrix.Rotation(CYC_TILT, 3, 'X')
G_r = CYC + Rc @ Vector((0, -0.17, 0.62))           # Cyclic-Griff (Modell-Koord. (0,-0.17,0.66), Mitte etwas tiefer)
f_r, n_r = (Rc @ Vector((0.15, 1, 0))).normalized(), Vector((-1, 0, 0))
n_r = (n_r - f_r * n_r.dot(f_r)).normalized()
f_l, n_l = Vector((-1, 0.2, 0)).normalized(), Vector((0, 0, -1))
S_l = recl(arms[-1]['S']) + OFF
W_l = S_l + Vector((-0.2, 0.78, -0.6)).normalized() * 0.45     # Unterarm leicht angewinkelt, Hand neben dem linken Oberschenkel
G_l = W_l + f_l * 0.095 + n_l * 0.034
COL = G_l - Vector((0, 0.6, 0.135)) * COL_S
targets = {1: (G_r, f_r, n_r, Vector((0.6, -0.3, -0.8))), -1: (G_l, f_l, n_l, Vector((0.6, -0.4, -0.6)))}

pose = {}
for sgn, A in arms.items():
    G, f, n, pole = targets[sgn]
    K = G - n * Rcurl
    W = K - f * 0.095
    S = recl(A['S']) + OFF
    print('[pilot] reach', sgn, round((W - S).length, 3), 'max', round((A['E'] - A['S']).length + (A['W'] - A['E']).length, 3))
    E = ik(S, W, (A['E'] - A['S']).length, (A['W'] - A['E']).length, pole.normalized())
    up_r, up_t = (A['E'] - A['S']).normalized(), (E - S).normalized()
    R_up = up_r.rotation_difference(up_t).to_matrix()
    fo_r, fo_t = (A['W'] - A['E']).normalized(), (W - E).normalized()
    R1 = (R_up @ fo_r).rotation_difference(fo_t).to_matrix() @ R_up
    # Unterarm-Drehung (Pronation) halb zur Hand hin -> kein "Bonbon"-Knick am Handgelenk
    R_hand = rot_to(A['d'], A['n'], f, n)
    n1 = R1 @ A['n']; nh = n - fo_t * n.dot(fo_t); n1p = n1 - fo_t * n1.dot(fo_t)
    ang = n1p.angle(nh) if n1p.length > 1e-4 and nh.length > 1e-4 else 0
    if n1p.cross(nh).dot(fo_t) < 0:
        ang = -ang
    R_fore = Matrix.Rotation(ang * 0.6, 3, fo_t) @ R1
    pose[sgn] = dict(S=S, E=E, W=W, K=K, G=G, R_up=R_up, R_fore=R_fore, R_hand=R_hand, f=f, n=n)

# ---- Beine: Hüfte 78° gebeugt, Knie 43°, Knie leicht gespreizt (Platz für den Knüppel)
def cen(pts):
    return sum(pts, Vector()) / len(pts)


def rot_v(a, b):
    return a.normalized().rotation_difference(b.normalized()).to_matrix()


def part(Rm, t):
    return Quaternion((1, 0, 0, 0)).slerp(Rm.to_quaternion(), t).to_matrix()


# ---- Beine: Zwei-Gelenk-Pose, Fußballen auf dem Pedal (Pedalbelag 25° geneigt)
legs = {}
for sgn in (1, -1):
    side = [p for p in V if p.x * sgn > 0.02 and abs(p.x) < 0.3]
    H = Vector((sgn * 0.09, HIP_R.y, HIP_R.z))
    Kn = cen([p for p in side if 0.47 < p.z < 0.51])
    Ak = cen([p for p in side if 0.10 < p.z < 0.12])
    toe = max((p for p in side if p.z < 0.04), key=lambda p: p.y)
    ball = Vector((Ak.x * 0.5 + toe.x * 0.5, Ak.y + 0.72 * (toe.y - Ak.y), 0.015))
    n_p = Vector((0, -0.906, 0.423))
    Bt = PEDALS[sgn] + Vector((0, 0.045, 0.18)) + n_p * 0.045
    Hn = H + OFF
    a, b = (Kn - H).length, (Ak - Kn).length
    pole = Vector((sgn * 0.35, 0.3, 1)).normalized()
    R_sh = Matrix.Rotation(math.radians(40), 3, 'X')
    for _ in range(12):
        At = Bt - R_sh @ (ball - Ak)
        Kt = ik(Hn, At, a, b, pole)
        R_th = rot_v(Kn - H, Kt - Hn)
        R_sh = rot_v(R_th @ (Ak - Kn), At - Kt) @ R_th
        ax = (At - Kt).normalized()                     # Fußspitze nach vorn: Unterschenkel um seine Achse drehen
        fw = R_sh @ (toe - Ak); fw -= ax * fw.dot(ax)
        want = Vector((0, 1, 0)); want -= ax * want.dot(ax)
        if fw.length > 1e-4 and want.length > 1e-4:
            ang = fw.angle(want)
            if fw.cross(want).dot(ax) < 0:
                ang = -ang
            R_sh = Matrix.Rotation(ang, 3, ax) @ R_sh
    print('[pilot] leg', sgn, 'reach', round((At - Hn).length, 3), 'max', round(a + b, 3), 'knee', tuple(round(x, 3) for x in Kt))
    fwd = R_sh @ (toe - Ak); print('[pilot] foot dir', sgn, tuple(round(x, 2) for x in fwd.normalized()), 'ankle', tuple(round(x, 3) for x in At))
    legs[sgn] = dict(H=H, Kn=Kn, Ak=Ak, Hn=Hn, Kt=Kt, At=At, R_th=R_th, R_rel=R_th.inverted() @ R_sh, ball=ball)

def curl(p, A, sgn):
    """Finger um den Griff schließen (Biege-Deformation ab der Knöchellinie)."""
    u = (p - A['K']).dot(A['d'])
    if u <= 0:
        return p
    across = (p - A['W']).dot(A['a']) * sgn          # >0 = Daumenseite
    k = ss(0.05, 0.028, across)
    if k <= 0:
        return p
    no = (p - A['K']).dot(A['n'])
    base = p - A['d'] * u - A['n'] * no
    phi = min(u / Rcurl, 4.2) * k
    r = Rcurl - no
    C = base + A['n'] * Rcurl
    return C - A['n'] * (r * math.cos(phi)) + A['d'] * (r * math.sin(phi)) + A['d'] * max(0, u - 4.2 * Rcurl) * 0


drop = []           # Körper-Hände/-Füße raus -> modellierte Handschuhe und Stiefel
weights = []        # je Vertex: (pelvis, up, fore, hand, side)
newco = []
for p in V:
    q = p.copy()
    w = [1.0, 0.0, 0.0, 0.0, 0]
    sgn = 1 if p.x >= 0 else -1
    A = arms[sgn]
    perp, s = 9.0, 0.0
    acc = 0.0
    for a_, b_ in ((A['S'], A['E']), (A['E'], A['W']), (A['W'], A['T'])):
        v_ = b_ - a_
        t_ = max(0.0, min(1.0, (p - a_).dot(v_) / v_.length_squared))
        dd_ = (a_ + v_ * t_ - p).length
        if dd_ < perp:
            perp, s = dd_, acc + t_ * v_.length
        acc += v_.length
    rad_ = 0.13 if s > (A['E'] - A['S']).length + (A['W'] - A['E']).length - 0.06 else 0.085 + 0.04 * (1 - ss(0.05, 0.15, s))
    inarm = (perp < rad_ and abs(p.x) > 0.12 and p.z > 0.6) or (abs(p.x) > 0.3 and p.z > 0.85)   # Daumen/Finger sicher zur Hand
    w_arm = ss(-0.02, 0.07, s) * (1.0 if inarm else 0.0)
    if w_arm > 0:
        P = pose[sgn]
        sE = (A['E'] - A['S']).length; sW = sE + (A['W'] - A['E']).length
        wf, wh = ss(sE - 0.05, sE + 0.05, s), ss(sW - 0.02, sW + 0.015, s)
        c = curl(p, A, sgn) if wh > 0 else p
        t_up = P['S'] + P['R_up'] @ (p + OFF - P['S'] - Vector()) if False else P['S'] + P['R_up'] @ (p - A['S'])
        t_fo = P['E'] + P['R_fore'] @ (p - A['E'])
        t_ha = P['W'] + P['R_hand'] @ (c - A['W'])
        arm_p = t_up * (1 - wf) + (t_fo * (1 - wh) + t_ha * wh) * wf
        q = (recl(p, wrec(p.z)) + OFF) * (1 - w_arm) + arm_p * w_arm
        w = [1 - w_arm, w_arm * (1 - wf), w_arm * wf * (1 - wh), w_arm * wf * wh, sgn]
    else:
        # Beine
        lz = p.z
        wh_ = ss(HIP_R.z + 0.06, HIP_R.z - 0.1, lz) if abs(p.x) < 0.32 else 0
        if wh_ > 0:
            L = legs[sgn]
            ws = ss(L['Kn'].z + 0.05, L['Kn'].z - 0.05, lz)
            k1 = L['Kn'] + part(L['R_rel'], ws) @ (p - L['Kn'])
            q = recl(L['H'] + part(L['R_th'], wh_) @ (k1 - L['H']), wrec(p.z)) + OFF
            w = [1 - wh_, 0.0, 0.0, 0.0, sgn, wh_ * (1 - ws), wh_ * ws]
        else:
            q = recl(p, wrec(p.z)) + OFF
    newco.append(q)
    drop.append((w[3] > 0.25) or (len(w) > 6 and w[6] > 0.5 and p.z < 0.15))
    weights.append(w)

for v, q in zip(bm.verts, newco):
    v.co = q
# Kopf + Hals weg (Kamera sitzt im Kopf), Loch schließen
eyeH = recl(eye_rest) + OFF
kill = [v for v, p, dr in zip(bm.verts, V, drop) if (p.z > 1.43 and abs(p.x) < 0.16) or dr]
bmesh.ops.delete(bm, geom=kill, context='VERTS')
bnd = [e for e in bm.edges if e.is_boundary]
if bnd:
    bmesh.ops.holes_fill(bm, edges=bnd, sides=0)
bm.verts.ensure_lookup_table()
bm.normal_update()
# Overall: leicht aufgedickt, Stiefel/Handschuhe etwas dicker
idx = {}
for v in bm.verts:
    v.co += v.normal * 0.009

me = bpy.data.meshes.new('Pilot')
bm.to_mesh(me)
ob = bpy.data.objects.new('Pilot', me)
bpy.context.scene.collection.objects.link(ob)
for p in me.polygons:
    p.use_smooth = True
# Materialien je Fläche
suit, glove, boot = material('P_Suit', '#55553f', 0.88), material('P_Glove2', '#a8875b', 0.72), material('P_Boot', '#2b241d', 0.6)
me.materials.append(suit); me.materials.append(glove); me.materials.append(boot)

# Gewichte (nach dem Löschen über die Original-Indizes zuordnen: Position -> nächster Vertex)
from mathutils.kdtree import KDTree
kd = KDTree(len(newco))
for i, q in enumerate(newco):
    kd.insert(q + Vector((0, 0, 0)), i)
kd.balance()
names = ['pelvis', 'R_up', 'R_fore', 'R_hand', 'L_up', 'L_fore', 'L_hand', 'R_thigh', 'R_shin', 'L_thigh', 'L_shin']
groups = {n: ob.vertex_groups.new(name=n) for n in names}
vw = []
for v in me.vertices:
    _, i, _ = kd.find(v.co - v.normal * 0.009)
    vw.append((i, weights[i]))
for v, (i, w) in zip(me.vertices, vw):
    pre = 'R_' if w[4] >= 0 else 'L_'
    groups['pelvis'].add([v.index], max(w[0], 0.0), 'REPLACE')
    for k, nm in ((1, 'up'), (2, 'fore'), (3, 'hand'), (5, 'thigh'), (6, 'shin')):
        if len(w) > k and w[k] > 1e-4:
            groups[pre + nm].add([v.index], w[k], 'REPLACE')
for p in me.polygons:
    ws = [vw[i][1] for i in p.vertices]
    if sum(w[3] for w in ws) / len(ws) > 0.5:
        p.material_index = 1
    elif all(V[vw[i][0]].z < 0.13 for i in p.vertices):
        p.material_index = 2

# Armature
arm = bpy.data.armatures.new('PilotRig')
ao = bpy.data.objects.new('PilotRig', arm)
bpy.context.scene.collection.objects.link(ao)
bpy.context.view_layer.objects.active = ao
bpy.ops.object.mode_set(mode='EDIT')
pel = arm.edit_bones.new('pelvis'); pel.head = Vector((SEAT_X, HIP_Y, HIP_Z)); pel.tail = pel.head + Vector((0, 0, 0.4))
for sgn, pre in ((1, 'R_'), (-1, 'L_')):
    P = pose[sgn]
    b1 = arm.edit_bones.new(pre + 'up'); b1.head, b1.tail, b1.parent = P['S'], P['E'], pel
    b2 = arm.edit_bones.new(pre + 'fore'); b2.head, b2.tail, b2.parent = P['E'], P['W'], b1; b2.use_connect = True
    b3 = arm.edit_bones.new(pre + 'hand'); b3.head, b3.tail, b3.parent = P['W'], P['K'], b2; b3.use_connect = True
for sgn, pre in ((1, 'R_'), (-1, 'L_')):
    L = legs[sgn]
    b1 = arm.edit_bones.new(pre + 'thigh'); b1.head, b1.tail, b1.parent = L['Hn'], L['Kt'], pel
    b2 = arm.edit_bones.new(pre + 'shin'); b2.head, b2.tail, b2.parent = L['Kt'], L['At'], b1; b2.use_connect = True
    b3 = arm.edit_bones.new(pre + 'foot'); b3.head, b3.tail, b3.parent = L['At'], L['At'] + Vector((0, 0.1, 0)), b2; b3.use_connect = True
bpy.ops.object.mode_set(mode='OBJECT')
ob.parent = ao
mod = ob.modifiers.new('Armature', 'ARMATURE'); mod.object = ao


# ---------- modellierte Teile (starr an einem Knochen)
def sweep(pts, radii, segs=14, caps=True, scl=(1, 1)):
    b = bmesh.new(); rings = []; u = None
    for i, c in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        ref = u if u is not None else (Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0)))
        u = (ref - t * ref.dot(t)).normalized(); v = t.cross(u)
        rings.append([b.verts.new(c + u * (radii[i] * scl[0] * math.cos(2 * math.pi * k / segs)) + v * (radii[i] * scl[1] * math.sin(2 * math.pi * k / segs))) for k in range(segs)])
    for r1, r2 in zip(rings, rings[1:]):
        for k in range(segs):
            b.faces.new((r1[k], r1[(k + 1) % segs], r2[(k + 1) % segs], r2[k]))
    if caps:
        for rr, rev in ((rings[0], True), (rings[-1], False)):
            c = b.verts.new(sum((x.co for x in rr), Vector()) / segs + (pts[0] - pts[1] if rev else pts[-1] - pts[-2]).normalized() * radii[0 if rev else -1] * 0.6)
            for k in range(segs):
                b.faces.new((rr[(k + 1) % segs], rr[k], c) if rev else (rr[k], rr[(k + 1) % segs], c))
    return b


def section_loft(secs, segs=20):
    """Stiefel: Querschnitte (y, Breite, Höhe, Boden-z, x-Mitte) als abgerundete Rechtecke."""
    b = bmesh.new(); rings = []
    for y, wdt, hgt, z0, xc in secs:
        ring = []
        for k in range(segs):
            a = 2 * math.pi * k / segs; ca, sa = math.cos(a), math.sin(a)
            ex = 0.5 * wdt * math.copysign(abs(ca) ** 0.6, ca)
            ez = hgt * 0.5 * (1 + math.copysign(abs(sa) ** (0.45 if sa < 0 else 0.8), sa))
            ring.append(b.verts.new((xc + ex, y, z0 + ez)))
        rings.append(ring)
    for r1, r2 in zip(rings, rings[1:]):
        for k in range(segs):
            b.faces.new((r1[k], r2[k], r2[(k + 1) % segs], r1[(k + 1) % segs]))
    for rr, rev in ((rings[0], True), (rings[-1], False)):
        c = b.verts.new(sum((x.co for x in rr), Vector()) / segs)
        for k in range(segs):
            b.faces.new((rr[k], rr[(k + 1) % segs], c) if rev else (rr[(k + 1) % segs], rr[k], c))
    return b


def add_part(name, parts, bone):
    """parts: [(bmesh, Materialname)] in Endlage; alles 100 % an einem Knochen."""
    m2 = bpy.data.meshes.new(name); b = bmesh.new()
    mats = []
    for pb, mn in parts:
        if mn not in mats:
            mats.append(mn)
        mi = mats.index(mn)
        tmp = bpy.data.meshes.new('tmp'); pb.to_mesh(tmp)
        for poly in tmp.polygons:
            poly.material_index = mi
        b.from_mesh(tmp); bpy.data.meshes.remove(tmp)
    b.to_mesh(m2)
    o2 = bpy.data.objects.new(name, m2); bpy.context.scene.collection.objects.link(o2)
    for mn in mats:
        m2.materials.append(bpy.data.materials[mn])
    for poly in m2.polygons:
        poly.use_smooth = True
    g = o2.vertex_groups.new(name=bone); g.add(list(range(len(m2.vertices))), 1.0, 'REPLACE')
    o2.parent = ao; md = o2.modifiers.new('Armature', 'ARMATURE'); md.object = ao
    ws = o2.modifiers.new('WN', 'WEIGHTED_NORMAL'); ws.keep_sharp = True
    return o2


material('P_Sole', '#151311', 0.85); material('P_Lace', '#1c1a17', 0.9); material('P_Glove3', '#9b7b52', 0.68)
extra = []
# Handschuh-Faust: lokales System x = Handrücken-Richtung (Gelenk->Knöchel), y = zur Griffseite, z = quer (Daumen = +z*sgn)
for sgn, pre in ((1, 'R_'), (-1, 'L_')):
    P = pose[sgn]; f = P['f'].normalized(); n = (P['n'] - f * P['n'].dot(f)).normalized(); a3 = f.cross(n)
    Wp = P['W']
    def L(x, y, z):
        return Wp + f * x + n * y + a3 * (z * sgn)
    parts = []
    # Handfläche/-rücken: flacher, abgerundeter Block aus Querschnitten
    palm = []
    for x, wdt, th in ((-0.005, 0.066, 0.034), (0.03, 0.08, 0.036), (0.07, 0.086, 0.032), (0.098, 0.084, 0.026)):
        palm.append((x, wdt, th))
    b = bmesh.new(); rings = []
    for x, wdt, th in palm:
        rings.append([b.verts.new(L(x, 0.5 * th * math.sin(2 * math.pi * k / 18) + 0.004, 0.5 * wdt * math.copysign(abs(math.cos(2 * math.pi * k / 18)) ** 0.5, math.cos(2 * math.pi * k / 18)) - 0.004)) for k in range(18)])
    for r1, r2 in zip(rings, rings[1:]):
        for k in range(18):
            b.faces.new((r1[k], r1[(k + 1) % 18], r2[(k + 1) % 18], r2[k]))
    for rr, rev in ((rings[0], True), (rings[-1], False)):
        c = b.verts.new(sum((x.co for x in rr), Vector()) / 18)
        for k in range(18):
            b.faces.new((rr[(k + 1) % 18], rr[k], c) if rev else (rr[k], rr[(k + 1) % 18], c))
    parts.append((b, 'P_Glove2'))
    # vier Finger um den Griff (Mitte bei x=0.095, y=Rcurl), je drei Glieder
    Cx, Cy = 0.095, Rcurl
    for zf, rad0, arc, rr_ in ((0.03, 0.0098, 4.2, 0.031), (0.01, 0.0102, 4.35, 0.031), (-0.011, 0.0096, 4.2, 0.030), (-0.03, 0.0085, 3.9, 0.028)):
        pts = []; rads = []
        for k in range(13):
            ph = arc * k / 12
            pts.append(L(Cx - 0.004 + rr_ * math.sin(ph), Cy - rr_ * math.cos(ph), zf)); rads.append(rad0 * (1 - 0.18 * k / 12))
        parts.append((sweep([L(Cx - 0.02, Cy - rr_ + 0.002, zf)] + pts, [rad0 * 1.05] + rads, 12), 'P_Glove2'))
        for k in (4, 8):   # Fingergelenke als leichte Verdickung
            parts.append((sweep([pts[k] - (pts[k + 1] - pts[k - 1]) * 0.25, pts[k] + (pts[k + 1] - pts[k - 1]) * 0.25], [rads[k] * 1.12, rads[k] * 1.12], 12), 'P_Glove2'))
    # Daumen: liegt auf der Gegenseite des Griffs
    th_pts = [L(0.02, 0.012, 0.035), L(0.05, 0.03, 0.052), L(0.08, 0.05, 0.05), L(0.1, 0.066, 0.036), L(0.112, 0.072, 0.02)]
    parts.append((sweep(th_pts, [0.016, 0.013, 0.0115, 0.0105, 0.0095], 12), 'P_Glove2'))
    # Stulpe (deckt das Handgelenk ab) + Klettriemen
    parts.append((sweep([L(-0.075, 0.003, -0.004), L(-0.03, 0.003, -0.004), L(0.0, 0.004, -0.004)], [0.039, 0.037, 0.036], 18, scl=(0.78, 1.05)), 'P_Glove2'))
    parts.append((sweep([L(-0.05, 0.003, -0.004), L(-0.035, 0.003, -0.004)], [0.041, 0.041], 18, caps=False, scl=(0.8, 1.07)), 'P_Glove3'))
    extra.append(add_part(pre + 'Glove', parts, pre + 'hand'))

# Stiefel: in Ruhelage (A-Pose) um den Fuß gebaut, dann mit der Unterschenkel-Pose mitgenommen
for sgn, pre in ((1, 'R_'), (-1, 'L_')):
    Lg = legs[sgn]; Ak = Lg['Ak']; xc = Ak.x + sgn * 0.004
    def T(co):
        return Lg['H'] + Lg['R_th'] @ (Lg['Kn'] - Lg['H'] + Lg['R_rel'] @ (co - Lg['Kn'])) + OFF
    y0 = Ak.y
    secs = [(y0 - 0.065, 0.068, 0.085, 0.014, xc), (y0 - 0.045, 0.084, 0.1, 0.014, xc), (y0 + 0.0, 0.092, 0.11, 0.014, xc), (y0 + 0.06, 0.1, 0.085, 0.014, xc + sgn * 0.004),
            (y0 + 0.12, 0.104, 0.064, 0.014, xc + sgn * 0.006), (y0 + 0.17, 0.096, 0.052, 0.014, xc + sgn * 0.004), (y0 + 0.2, 0.078, 0.044, 0.014, xc), (y0 + 0.216, 0.05, 0.034, 0.016, xc)]
    upper = section_loft(secs)
    sole = section_loft([(y - 0.004 if i == 0 else y + 0.004 if i == len(secs) - 1 else y, w_ + 0.01, 0.02, 0.0, x_) for i, (y, w_, h_, z_, x_) in enumerate(secs)])
    shaft = sweep([Vector((xc, y0 - 0.012, 0.07)), Vector((xc, y0 - 0.014, 0.15)), Vector((xc, y0 - 0.016, 0.215))], [0.058, 0.053, 0.054], 20)
    collar = sweep([Vector((xc, y0 - 0.016, 0.205)), Vector((xc, y0 - 0.016, 0.222))], [0.058, 0.058], 20, caps=False)
    lace = []
    for k in range(5):     # Schnürung auf dem Rist
        yy = y0 + 0.035 + k * 0.022; zz = 0.1 - k * 0.006
        lace.append((sweep([Vector((xc - 0.022, yy, zz)), Vector((xc + 0.022, yy, zz))], [0.004, 0.004], 8), 'P_Lace'))
    tongue = sweep([Vector((xc, y0 + 0.11, 0.075)), Vector((xc, y0 + 0.03, 0.115)), Vector((xc, y0 - 0.0, 0.2))], [0.022, 0.024, 0.026], 12, scl=(1.0, 0.35))
    parts = [(upper, 'P_Boot'), (sole, 'P_Sole'), (shaft, 'P_Boot'), (collar, 'P_Sole'), (tongue, 'P_Boot')] + lace
    for pb, _ in parts:
        for v in pb.verts:
            v.co = T(v.co)
    extra.append(add_part(pre + 'Boot', parts, pre + 'shin'))

for o in bpy.context.scene.objects: o.select_set(False)
ob.select_set(True); ao.select_set(True)
for o2 in extra: o2.select_set(True); bpy.context.view_layer.objects.active = ao
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'heli_pilot.glb'), export_format='GLB', use_selection=True, export_yup=True, export_skins=True, export_apply=False)
meta = {'eye': b2t(eyeH), 'gripR': b2t(pose[1]['W']), 'gripL': b2t(pose[-1]['W']), 'cyclic': b2t(CYC), 'cycTilt': CYC_TILT, 'collective': b2t(COL)}
json.dump(meta, open(os.path.join(OUT, 'heli_pilot.json'), 'w'))
print('[pilot] meta', meta, 'verts', len(me.vertices))
for sgn in (1, -1):
    print('[pilot] arm', sgn, {k: tuple(round(x, 3) for x in arms[sgn][k]) for k in ('S', 'T', 'n')}, 'E', tuple(round(x, 3) for x in pose[sgn]['E']))
