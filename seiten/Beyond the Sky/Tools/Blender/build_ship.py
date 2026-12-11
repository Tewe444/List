# Baut die Spieler-Korvette "Wanderer" (ca. 52 m) und exportiert sie als FBX für Unity.
# Aufruf:  blender -b --factory-startup --python Tools/Blender/build_ship.py -- <ausgabe.fbx>
#
# Blender-Achsen: Nase zeigt nach -Y, oben ist +Z. Mit axis_forward='-Z', axis_up='Y'
# landet die Nase in Unity auf +Z.
# Der Rumpf ist innen hohl (ca. 3 m Deckenhöhe) – das Innere kommt in Schritt 5.
# Leere Objekte markieren Kamera-, Triebwerks- und Waffenpunkte:
#   CockpitCam, Engine_L, Engine_R, Engine_C, Hardpoint_1..4, InteriorSpawn

import bpy
import bmesh
import math
import random
import sys
from mathutils import Vector, Matrix

random.seed(7)

argv = sys.argv
out_path = argv[argv.index("--") + 1] if "--" in argv else "Corvette.fbx"

# ---------- Szene leeren ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

MATS = {}


def mat(name, color):
    if name not in MATS:
        m = bpy.data.materials.new(name)
        m.diffuse_color = (*color, 1.0)
        MATS[name] = m
    return MATS[name]


mat("Hull", (0.78, 0.79, 0.8))
mat("HullDark", (0.16, 0.17, 0.19))
mat("Trim", (0.95, 0.45, 0.1))
mat("Glass", (0.05, 0.08, 0.12))
mat("EngineGlow", (0.4, 0.7, 1.0))
mat("NavRed", (1.0, 0.1, 0.05))
mat("NavGreen", (0.1, 1.0, 0.2))
# Innenraum
mat("InteriorWall", (0.62, 0.64, 0.66))
mat("InteriorFloor", (0.2, 0.21, 0.22))
mat("InteriorTrim", (0.3, 0.32, 0.35))
mat("Screen", (0.2, 0.6, 1.0))
mat("LightStrip", (1.0, 0.95, 0.85))
mat("Seat", (0.12, 0.12, 0.13))
mat("Reactor", (0.3, 0.9, 1.0))
mat("WindowGlass", (0.55, 0.7, 0.85))

ship_root = bpy.data.objects.new("Corvette", None)
scene.collection.objects.link(ship_root)


def box_uv(bm, scale=0.125):
    """Würfel-Projektion: jede Fläche nach ihrer Hauptachse – Paneltextur kachelt alle 8 m."""
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for loop in f.loops:
            co = loop.vert.co
            if ax == 0:
                loop[uv].uv = (co.y * scale, co.z * scale)
            elif ax == 1:
                loop[uv].uv = (co.x * scale, co.z * scale)
            else:
                loop[uv].uv = (co.x * scale, co.y * scale)


def finish(bm, name, materials, smooth_angle=35.0, bevel=0.0, segments=2):
    box_uv(bm)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in materials:
        me.materials.append(MATS[m])
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    ob.parent = ship_root
    for p in me.polygons:
        p.use_smooth = True
    if bevel > 0:
        mod = ob.modifiers.new("Bevel", 'BEVEL')
        mod.width = bevel
        mod.segments = segments
        mod.limit_method = 'ANGLE'
        mod.angle_limit = math.radians(30)
        mod.harden_normals = True
    # Kanten ab einem Winkel hart, Rest weich
    ws = ob.modifiers.new("Smooth", 'WEIGHTED_NORMAL')
    ws.keep_sharp = True
    me.set_sharp_from_angle(angle=math.radians(smooth_angle))
    return ob


def superellipse(w, h, n=48, power=3.2):
    pts = []
    for i in range(n):
        a = i / n * math.tau
        c, s = math.cos(a), math.sin(a)
        x = math.copysign(abs(c) ** (2 / power), c) * w * 0.5
        z = math.copysign(abs(s) ** (2 / power), s) * h * 0.5
        pts.append((x, z))
    return pts


def loft(name, stations, material_ids, n=48, cap_start=True, cap_end=True, power=3.2, mats=("Hull",), hole=None):
    """stations: (f, Breite, Höhe, z-Mitte) – f = Abstand nach vorne (Blender -Y)."""
    bm = bmesh.new()
    rings = []
    for (f, w, h, zc) in stations:
        ring = [bm.verts.new((x, -f, z + zc)) for (x, z) in superellipse(w, h, n, power)]
        rings.append(ring)
    for r in range(len(rings) - 1):
        a, b = rings[r], rings[r + 1]
        for i in range(n):
            j = (i + 1) % n
            face = bm.faces.new((a[i], a[j], b[j], b[i]))
            face.material_index = material_ids(r, i, n) if callable(material_ids) else 0
    if cap_start:
        bm.faces.new(list(reversed(rings[0])))
    if cap_end:
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # Rundherum etwas feiner unterteilen (glattere Silhouette)
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.y - e.verts[1].co.y) > 0.5],
                              cuts=1, use_grid_fill=True)
    if hole is not None:
        # Öffnung ausschneiden (z. B. über der Brücke, unter der Glaskuppel)
        gone = [f for f in bm.faces if hole(f.calc_center_median())]
        bmesh.ops.delete(bm, geom=gone, context='FACES')
    return finish(bm, name, mats, smooth_angle=50)


def cube(name, center, size, mats=("HullDark",), bevel=0.06, rot=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if rot is not None:
        bmesh.ops.rotate(bm, cent=Vector((0, 0, 0)), matrix=rot, verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
    return finish(bm, name, mats, smooth_angle=30, bevel=bevel)


def cylinder(name, center, radius, length, mats=("HullDark",), segs=40, radius2=None, bevel=0.05):
    """Zylinder entlang der Längsachse (Y)."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=radius,
                          radius2=radius if radius2 is None else radius2, depth=length)
    bmesh.ops.rotate(bm, cent=Vector((0, 0, 0)), matrix=Matrix.Rotation(math.radians(90), 3, 'X'), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
    return finish(bm, name, mats, smooth_angle=40, bevel=bevel)


def empty(name, loc, rot=(0, 0, 0)):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 1.0
    e.location = loc
    e.rotation_euler = rot
    scene.collection.objects.link(e)
    e.parent = ship_root
    return e


# ---------- Rumpf ----------
# f: nach vorne (m), Breite, Höhe, Mitte-z
hull_stations = [
    (-26.0, 8.0, 5.6, 0.2),
    (-24.0, 10.5, 7.0, 0.2),
    (-14.0, 12.0, 7.6, 0.2),
    (-2.0, 12.0, 7.6, 0.2),
    (8.0, 11.0, 7.0, 0.0),
    (16.0, 8.4, 5.6, -0.3),
    (22.0, 5.0, 3.6, -0.6),
    (25.5, 2.0, 1.6, -0.8),
    (26.5, 0.6, 0.6, -0.8),
]


def hull_mat(r, i, n):
    # unterer Rumpf dunkel, ein orangefarbener Zierstreifen an den Flanken
    a = i / n
    if 0.6 < a < 0.9:
        return 1
    if r in (2, 3) and (0.02 < a < 0.05 or 0.45 < a < 0.48):
        return 2
    return 0


CANOPY_HALF = [(6.0, 2.8), (9.0, 3.1), (13.0, 2.8), (16.5, 1.8), (17.5, 0.8)]


def canopy_half_width(f):
    if f <= CANOPY_HALF[0][0] or f >= CANOPY_HALF[-1][0]:
        return 0.0
    for (f0, w0), (f1, w1) in zip(CANOPY_HALF, CANOPY_HALF[1:]):
        if f0 <= f <= f1:
            return w0 + (w1 - w0) * (f - f0) / (f1 - f0)
    return 0.0


def bridge_hole(c):
    f = -c.y
    return 7.0 < f < 17.2 and c.z > 1.6 and abs(c.x) < canopy_half_width(f) - 0.35


loft("Hull", hull_stations, hull_mat, n=64, mats=("Hull", "HullDark", "Trim"), hole=bridge_hole)

# Brücke mit Glaskuppel oben vorne
loft("Canopy", [
    (6.0, 5.6, 1.0, 3.1),
    (9.0, 6.2, 2.6, 3.6),
    (13.0, 5.6, 2.4, 3.2),
    (16.5, 3.6, 1.4, 2.6),
    (17.5, 1.6, 0.6, 2.3),
], 0, n=48, mats=("Glass",), power=2.4)
# Rahmen der Kuppel
# Rahmen der Kuppel: dünne Streben oben und an den Seiten (die Sicht nach vorne bleibt frei)
for k, (f, top, half) in enumerate(((8.0, 4.95, 3.0), (11.0, 4.85, 2.95), (14.0, 4.35, 2.4))):
    cube(f"CanopyBarTop{k}", (0, -f, top), (half * 1.6, 0.22, 0.14), mats=("Hull",), bevel=0.03)
    for sx in (-1, 1):
        cube(f"CanopyPost{k}{sx}", (sx * half, -f, top - 1.0), (0.18, 0.22, 1.9), mats=("Hull",), bevel=0.03)
cube("CanopyKeel", (0, -12.0, 4.97), (0.2, 9.0, 0.14), mats=("Hull",), bevel=0.03)

# Rückenaufbau (Antennen, Sensoren, Panele)
cube("Spine", (0, 6, 4.4), (3.4, 18, 1.4), mats=("Hull",), bevel=0.15)
cube("SpineTop", (0, 8, 5.2), (2.0, 10, 0.5), mats=("HullDark",), bevel=0.08)
mast = cube("Antenna", (0, 15.5, 6.0), (0.15, 0.15, 2.6), mats=("HullDark",), bevel=0.02)
dish = cylinder("SensorDish", (0, 0, 0), 0.9, 0.25, mats=("Hull",), radius2=0.3)
dish.rotation_euler = (math.radians(-60), 0, 0)
dish.location = (1.2, 2.0, 5.5)  # erst drehen, dann platzieren (sonst landet sie im Schiff)

# Kleinteile auf dem Rumpf (Greebles) – geben Größe und Detail
for i in range(70):
    f = random.uniform(-20, 4)
    x = random.uniform(-3.0, 3.0)
    side = random.random() < 0.25
    sz = (random.uniform(0.4, 1.8), random.uniform(0.4, 2.8), random.uniform(0.15, 0.6))
    if side:
        sgn = random.choice((-1, 1))
        cube(f"Greeble{i}", (sgn * 6.05, -f, random.uniform(-1.5, 2.0)), (sz[2], sz[1], sz[0]),
             mats=(random.choice(("HullDark", "Hull")),), bevel=0.03)
    else:
        cube(f"Greeble{i}", (x, -f, 3.9), sz, mats=(random.choice(("HullDark", "Hull", "Hull")),), bevel=0.03)

# Bauch: Ladeluke und Kufen
cube("CargoHatch", (0, 10, -3.7), (6, 12, 0.3), mats=("HullDark",), bevel=0.08)
for sx in (-1, 1):
    cube(f"Skid{sx}", (sx * 3.6, 4, -4.0), (0.6, 22, 0.5), mats=("HullDark",), bevel=0.1)

# ---------- Flügel ----------
WING_Z = -0.9  # tiefer gesetzt, damit die Deckfenster auf Augenhöhe liegen


def wing(sign):
    bm = bmesh.new()
    # Wurzel am Rumpf, gepfeilt nach hinten
    root_f, root_b, tip_f, tip_b = 4.0, -17.0, -10.0, -16.5
    xr, xt = 5.6, 17.0
    tr, tt = 0.65, 0.35
    z = WING_Z
    pts = [
        (xr, root_f, z + tr), (xr, root_b, z + tr), (xt, tip_b, z + tt), (xt, tip_f, z + tt),
        (xr, root_f, z - tr), (xr, root_b, z - tr), (xt, tip_b, z - tt), (xt, tip_f, z - tt),
    ]
    v = [bm.verts.new((sign * x, -f, zz)) for (x, f, zz) in pts]
    for idx in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 3, 7, 4), (1, 5, 6, 2), (2, 6, 7, 3), (0, 4, 5, 1)):
        bm.faces.new([v[i] for i in idx])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=2, use_grid_fill=True)
    ob = finish(bm, "Wing_" + ("R" if sign > 0 else "L"), ("Hull",), smooth_angle=30, bevel=0.12, segments=3)
    # Zierstreifen und Flügelspitze
    cube(f"WingStripe{sign}", (sign * 12.5, 12.5, WING_Z + 0.37), (5.0, 1.0, 0.08), mats=("Trim",), bevel=0.02,
         rot=Matrix.Rotation(math.radians(sign * 22), 3, 'Z'))
    cube(f"WingTip{sign}", (sign * 17.1, 13.3, WING_Z), (0.5, 6.6, 0.9), mats=("HullDark",), bevel=0.1)
    cube(f"NavLight{sign}", (sign * 17.4, 10.2, WING_Z), (0.25, 0.4, 0.25),
         mats=("NavGreen" if sign > 0 else "NavRed",), bevel=0.04)
    return ob


wing(1)
wing(-1)

# ---------- Triebwerke ----------
for sx, name in ((-1, "L"), (1, "R")):
    x = sx * 8.6
    cylinder(f"Nacelle_{name}", (x, 22.0, -0.2), 2.3, 14.0, mats=("Hull",), segs=48, bevel=0.1)
    cylinder(f"NacelleIntake_{name}", (x, 14.6, -0.2), 2.0, 1.2, mats=("HullDark",), segs=48, radius2=2.4)
    cylinder(f"Nozzle_{name}", (x, 29.8, -0.2), 2.1, 1.8, mats=("HullDark",), segs=48, radius2=1.7)
    cylinder(f"NozzleGlow_{name}", (x, 30.55, -0.2), 1.55, 0.3, mats=("EngineGlow",), segs=48, bevel=0.0)
    cube(f"Pylon_{name}", (sx * 6.6, 21.0, -0.2), (2.6, 7.0, 0.8), mats=("HullDark",), bevel=0.1)
    for r in range(4):  # Kühlrippen
        cylinder(f"Rib_{name}{r}", (x, 18.0 + r * 2.2, -0.2), 2.42, 0.35, mats=("HullDark",), segs=48, bevel=0.02)
    empty(f"Engine_{name}", (x, 30.75, -0.2))

# Haupttriebwerk im Heck
cylinder("MainNozzle", (0, 27.0, 0.2), 3.0, 2.4, mats=("HullDark",), segs=56, radius2=2.4)
cylinder("MainNozzleGlow", (0, 28.15, 0.2), 2.2, 0.3, mats=("EngineGlow",), segs=56, bevel=0.0)
empty("Engine_C", (0, 28.35, 0.2))


# ---------- Innenraum (begehbar) ----------
# Hauptdeck: Boden z=-1.6, Decke z=1.8, Wände x=±4.3, von f=-21 (Maschinenraum) bis f=3.
# Rampe f=3…10 hinauf zur Brücke (Boden z=2.0) unter der Glaskuppel.
DECK, CEIL, WALL = -1.6, 1.8, 4.3


def slab(name, f0, f1, x0, x1, z0, z1, m="InteriorWall", bevel=0.02):
    """Quader zwischen f0..f1 (vorne), x0..x1, z0..z1."""
    return cube(name, ((x0 + x1) / 2, -(f0 + f1) / 2, (z0 + z1) / 2), (x1 - x0, f1 - f0, z1 - z0), mats=(m,), bevel=bevel)


def wall_with_door(name, f, x_half, door_half, door_top, z0=DECK, z1=CEIL, m="InteriorWall"):
    slab(name + "_L", f - 0.1, f + 0.1, -x_half, -door_half, z0, z1, m)
    slab(name + "_R", f - 0.1, f + 0.1, door_half, x_half, z0, z1, m)
    slab(name + "_Top", f - 0.1, f + 0.1, -door_half, door_half, door_top, z1, m)
    slab(name + "_Frame", f - 0.14, f + 0.14, -door_half - 0.08, door_half + 0.08, door_top, door_top + 0.12, "InteriorTrim")


# Boden, Decke, Seiten- und Rückwand des Hauptdecks
slab("Interior_Floor", -21, 3, -WALL, WALL, DECK - 0.2, DECK, "InteriorFloor")
slab("Interior_Ceiling", -21, 3, -WALL, WALL, CEIL, CEIL + 0.15)
slab("Interior_WallL", -21, 3, -WALL - 0.15, -WALL, DECK, CEIL)
slab("Interior_WallR", -21, 3, WALL, WALL + 0.15, DECK, CEIL)
slab("Interior_WallBack", -21.15, -21, -WALL, WALL, DECK, CEIL)
# Sockelleisten
for sx in (-1, 1):
    slab(f"Interior_Skirt{sx}", -21, 3, sx * WALL - (0.12 if sx > 0 else 0), sx * WALL + (0.12 if sx < 0 else 0), DECK, DECK + 0.15, "InteriorTrim")

# Trennwände mit Türen: Maschinenraum | Aufenthaltsraum | Gang
wall_with_door("Interior_Bulkhead1", -14, WALL, 0.8, 0.8)
wall_with_door("Interior_Bulkhead2", -2, WALL, 0.8, 0.8)
# Vorderwand des Decks mit Öffnung zur Rampe
slab("Interior_FrontL", 2.9, 3.1, -WALL, -1.5, DECK, CEIL)
slab("Interior_FrontR", 2.9, 3.1, 1.5, WALL, DECK, CEIL)

# Lichtleisten an der Decke
for sx in (-1.6, 1.6):
    slab(f"Interior_Light{sx}", -20.5, 2.5, sx - 0.12, sx + 0.12, CEIL - 0.05, CEIL, "LightStrip", bevel=0.0)

# --- Maschinenraum (f -21 … -14) ---
cyl = cylinder("Interior_Reactor", (0, 0, 0), 0.75, 3.4, mats=("Reactor",), segs=40, bevel=0.0)
cyl.rotation_euler = (math.radians(90), 0, 0)
cyl.location = (0, 17.5, 0.1)
for k, z in enumerate((-1.3, -0.2, 0.9)):
    ring = cylinder(f"Interior_ReactorRing{k}", (0, 0, 0), 1.0, 0.18, mats=("InteriorTrim",), segs=40, bevel=0.02)
    ring.rotation_euler = (math.radians(90), 0, 0)
    ring.location = (0, 17.5, z)
slab("Interior_ReactorBase", -18.6, -16.4, -1.1, 1.1, DECK, DECK + 0.3, "InteriorTrim")
slab("Interior_ReactorCap", -18.6, -16.4, -1.1, 1.1, CEIL - 0.35, CEIL, "InteriorTrim")
for sx in (-1, 1):
    for k in range(3):  # Rohre an den Wänden
        pipe = cylinder(f"Interior_Pipe{sx}{k}", (sx * (WALL - 0.25), 17.5, -0.6 + k * 0.55), 0.12, 6.6,
                        mats=("InteriorTrim",), segs=16, bevel=0.0)
    slab(f"Interior_EngConsole{sx}", -15.2, -14.4, sx * 2.0 - 0.6, sx * 2.0 + 0.6, DECK, DECK + 1.0, "InteriorTrim")
    slab(f"Interior_EngScreen{sx}", -14.45, -14.35, sx * 2.0 - 0.5, sx * 2.0 + 0.5, DECK + 1.05, DECK + 1.6, "Screen", bevel=0.0)

# --- Aufenthaltsraum (f -14 … -2) ---
def vcyl(name, f, x, z0, z1, r, m="InteriorTrim", segs=32, r2=None, bevel=0.01):
    """Senkrechter Zylinder bei (f, x) von z0 bis z1."""
    c = cylinder(name, (0, 0, 0), r, z1 - z0, mats=(m,), segs=segs, radius2=r2, bevel=bevel)
    c.rotation_euler = (math.radians(90), 0, 0)
    c.location = (x, -f, (z0 + z1) / 2)
    return c


# Messetisch: Platte mit Kante, leuchtendem Kartentisch in der Mitte, Säulenfuß
TF, TT = -8.0, -0.85  # Mitte vorne/hinten, Oberkante
slab("Interior_TableTop", TF - 1.15, TF + 1.15, -0.75, 0.75, TT - 0.07, TT, "InteriorTrim", bevel=0.03)
slab("Interior_TableEdgeA", TF - 1.17, TF + 1.17, -0.77, -0.72, TT - 0.09, TT + 0.005, "Trim", bevel=0.01)
slab("Interior_TableEdgeB", TF - 1.17, TF + 1.17, 0.72, 0.77, TT - 0.09, TT + 0.005, "Trim", bevel=0.01)
slab("Interior_TableInlay", TF - 0.75, TF + 0.75, -0.42, 0.42, TT, TT + 0.006, "Seat", bevel=0.0)
slab("Interior_TableMap", TF - 0.68, TF + 0.68, -0.35, 0.35, TT + 0.006, TT + 0.01, "Screen", bevel=0.0)
vcyl("Interior_TableColumn", TF, 0, DECK + 0.05, TT - 0.07, 0.11)
vcyl("Interior_TableFoot", TF, 0, DECK, DECK + 0.06, 0.5, "HullDark", segs=40)
vcyl("Interior_TableFlange", TF, 0, TT - 0.12, TT - 0.07, 0.32, "HullDark")
for k, ff in enumerate((TF - 0.9, TF + 0.9)):
    slab(f"Interior_TableBrace{k}", min(TF, ff), max(TF, ff), -0.05, 0.05, TT - 0.12, TT - 0.08, "HullDark", bevel=0.005)
# Kleinkram auf dem Tisch
for k, (ff, xx) in enumerate(((TF - 0.9, -0.5), (TF + 0.85, 0.48), (TF + 0.7, -0.52))):
    vcyl(f"Interior_Mug{k}", ff, xx, TT, TT + 0.1, 0.045, "Trim" if k == 1 else "InteriorWall", segs=16, bevel=0.0)
slab("Interior_Tablet", TF + 0.25, TF + 0.6, 0.45, 0.68, TT, TT + 0.015, "HullDark", bevel=0.004)
slab("Interior_TabletScreen", TF + 0.27, TF + 0.58, 0.47, 0.66, TT + 0.015, TT + 0.018, "Screen", bevel=0.0)

# Vier Stühle: Polster, Lehne, Armlehnen, Drehfuß
for k, (ff, sx) in enumerate(((TF - 0.6, -1), (TF + 0.6, -1), (TF - 0.6, 1), (TF + 0.6, 1))):
    cx = sx * 1.15
    vcyl(f"Interior_ChairFoot{k}", ff, cx, DECK, DECK + 0.04, 0.26, "HullDark", segs=24)
    vcyl(f"Interior_ChairPost{k}", ff, cx, DECK + 0.04, DECK + 0.36, 0.04)
    slab(f"Interior_ChairShell{k}", ff - 0.25, ff + 0.25, cx - 0.25, cx + 0.25, DECK + 0.36, DECK + 0.41, "InteriorTrim", bevel=0.02)
    slab(f"Interior_ChairSeat{k}", ff - 0.23, ff + 0.23, cx - 0.23, cx + 0.23, DECK + 0.41, DECK + 0.48, "Seat", bevel=0.03)
    bx = cx + sx * 0.25  # Lehne außen
    slab(f"Interior_ChairBack{k}", ff - 0.24, ff + 0.24, bx - (0.06 if sx > 0 else 0), bx + (0 if sx > 0 else 0.06), DECK + 0.41, DECK + 1.05, "Seat", bevel=0.03)
    slab(f"Interior_ChairBackTrim{k}", ff - 0.2, ff + 0.2, bx - (0.07 if sx > 0 else -0.06), bx - (0.06 if sx > 0 else -0.07), DECK + 0.9, DECK + 0.95, "Trim", bevel=0.0)
    for a, fa in enumerate((ff - 0.25, ff + 0.25)):
        slab(f"Interior_ChairArm{k}{a}", fa - 0.03, fa + 0.03, cx - 0.2, cx + 0.2, DECK + 0.62, DECK + 0.66, "InteriorTrim", bevel=0.01)
        slab(f"Interior_ChairArmPost{k}{a}", fa - 0.02, fa + 0.02, bx - 0.04, bx + 0.04, DECK + 0.41, DECK + 0.64, "InteriorTrim", bevel=0.0)

# Pendelleuchte über dem Tisch
vcyl("Interior_TableLampRod", TF, 0, 1.2, CEIL, 0.015, segs=8, bevel=0.0)
vcyl("Interior_TableLamp", TF, 0, 1.08, 1.2, 0.35, "HullDark", segs=32, r2=0.2)
vcyl("Interior_TableLampGlow", TF, 0, 1.06, 1.08, 0.3, "LightStrip", segs=32, bevel=0.0)

# Küchenzeile rechts (f -3.9 … -2.3)
GF0, GF1 = -3.95, -2.25
slab("Interior_GalleyBase", GF0, GF1, WALL - 0.62, WALL, DECK, -0.72, "InteriorWall", bevel=0.02)
slab("Interior_GalleyTop", GF0 - 0.03, GF1 + 0.03, WALL - 0.66, WALL, -0.72, -0.67, "HullDark", bevel=0.01)
for k in range(2):
    f0 = GF0 + 0.05 + k * 0.85
    slab(f"Interior_GalleyDoor{k}", f0, f0 + 0.75, WALL - 0.635, WALL - 0.62, DECK + 0.1, -0.8, "InteriorTrim", bevel=0.005)
    slab(f"Interior_GalleyHandle{k}", f0 + 0.3, f0 + 0.45, WALL - 0.66, WALL - 0.635, -0.95, -0.92, "Trim", bevel=0.0)
slab("Interior_GalleySink", GF0 + 0.2, GF0 + 0.7, WALL - 0.5, WALL - 0.15, -0.69, -0.665, "Seat", bevel=0.0)
vcyl("Interior_GalleyTap", GF0 + 0.45, WALL - 0.1, -0.67, -0.45, 0.02, "InteriorWall", segs=12, bevel=0.0)
slab("Interior_GalleySpout", GF0 + 0.43, GF0 + 0.47, WALL - 0.3, WALL - 0.1, -0.47, -0.44, "InteriorWall", bevel=0.0)
slab("Interior_Cooker", GF1 - 0.75, GF1 - 0.1, WALL - 0.55, WALL - 0.1, -0.67, -0.655, "HullDark", bevel=0.0)
for k, (df, dx) in enumerate(((-0.25, -0.2), (-0.55, -0.2), (-0.25, 0.1), (-0.55, 0.1))):
    vcyl(f"Interior_CookerRing{k}", GF1 + df - 0.1, WALL - 0.32 + dx * 0.5, -0.655, -0.65, 0.09, "Trim", segs=20, bevel=0.0)
slab("Interior_GalleyCabinet", GF0, GF1, WALL - 0.4, WALL, 0.55, 1.45, "InteriorWall", bevel=0.02)
for k in range(2):
    f0 = GF0 + 0.05 + k * 0.85
    slab(f"Interior_CabinetDoor{k}", f0, f0 + 0.75, WALL - 0.415, WALL - 0.4, 0.6, 1.4, "InteriorTrim", bevel=0.005)
slab("Interior_GalleyLight", GF0 + 0.1, GF1 - 0.1, WALL - 0.35, WALL - 0.3, 0.53, 0.55, "LightStrip", bevel=0.0)

# Frachtkisten vorne links (f 1.9 … 2.8)
for k, (f0, x0, z0, w, h) in enumerate(((1.9, -WALL + 0.05, DECK, 0.9, 0.7), (1.95, -WALL + 1.0, DECK, 0.8, 0.6), (1.95, -WALL + 0.1, DECK + 0.7, 0.8, 0.55))):
    slab(f"Interior_Crate{k}", f0, f0 + 0.85, x0, x0 + w, z0, z0 + h, "HullDark", bevel=0.03)
    for b, zz in enumerate((z0 + 0.08, z0 + h - 0.12)):
        slab(f"Interior_CrateBand{k}{b}", f0 - 0.01, f0 + 0.86, x0 - 0.01, x0 + w + 0.01, zz, zz + 0.04, "Trim", bevel=0.0)
    slab(f"Interior_CrateLabel{k}", f0 - 0.012, f0, x0 + 0.2, x0 + w - 0.2, z0 + h * 0.35, z0 + h * 0.6, "InteriorWall", bevel=0.0)

# Regal unter dem linken Wandbildschirm
slab("Interior_ShelfL", -6.1, -3.5, -WALL, -WALL + 0.35, -0.75, -0.71, "InteriorTrim", bevel=0.01)
for k in range(5):
    slab(f"Interior_ShelfBox{k}", -6.0 + k * 0.5, -5.62 + k * 0.5, -WALL + 0.03, -WALL + 0.3, -0.71, -0.45 - (k % 2) * 0.1, "Seat" if k % 2 else "InteriorWall", bevel=0.01)
# Kojen links
for k, z in enumerate((-1.1, 0.35)):
    slab(f"Interior_Bunk{k}", -13.4, -10.6, -WALL, -WALL + 1.0, z - 0.12, z, "InteriorTrim")
    slab(f"Interior_Mattress{k}", -13.3, -10.7, -WALL, -WALL + 0.95, z, z + 0.14, "Seat")
slab("Interior_BunkPost", -10.65, -10.55, -WALL + 0.9, -WALL + 1.0, DECK, CEIL, "InteriorTrim")
# Spinde rechts
for k in range(5):
    slab(f"Interior_Locker{k}", -12.8 + k * 1.0, -12.0 + k * 1.0, WALL - 0.6, WALL, DECK, 0.7, "InteriorTrim")
# Wandbildschirme
slab("Interior_WallScreenL", -6.2, -3.4, -WALL + 0.01, -WALL + 0.06, -0.4, 0.9, "Screen", bevel=0.0)
slab("Interior_WallScreenR", -9.5, -7.5, WALL - 0.06, WALL - 0.01, -0.2, 0.8, "Screen", bevel=0.0)

# --- Rampe zur Brücke (f 3 … 10) ---
ramp_len = math.hypot(7.0, 3.6)
ramp = cube("Interior_Ramp", (0, 0, 0), (2.9, ramp_len, 0.2), mats=("InteriorFloor",), bevel=0.02)
ramp.rotation_euler = (-math.atan2(3.6, 7.0), 0, 0)  # steigt nach vorne (-Y) an
ramp.location = (0, -6.5, (DECK + 2.0) / 2 - 0.1)
for sx in (-1, 1):
    slab(f"Interior_RampWall{sx}", 3.0, 10.0, sx * 1.5 - (0 if sx > 0 else 0.15), sx * 1.5 + (0.15 if sx > 0 else 0), DECK, 3.6)
    slab(f"Interior_RampRail{sx}", 3.0, 10.0, sx * 1.35 - 0.04, sx * 1.35 + 0.04, 0.3, 0.38, "InteriorTrim")
ceil = cube("Interior_RampCeiling", (0, 0, 0), (3.2, math.hypot(4.5, 1.9), 0.15), mats=("InteriorWall",), bevel=0.02)
ceil.rotation_euler = (-math.atan2(1.9, 4.5), 0, 0)
ceil.location = (0, -5.25, (CEIL + 3.7) / 2 + 0.05)

# --- Brücke (f 10 … 16.6, Boden z=2.0) ---
BF = 2.0
slab("Interior_BridgeFloor", 10.0, 16.6, -2.7, 2.7, BF - 0.2, BF, "InteriorFloor")
for sx in (-1, 1):
    slab(f"Interior_BridgeWall{sx}", 9.8, 16.6, sx * 2.7 - (0 if sx > 0 else 0.15), sx * 2.7 + (0.15 if sx > 0 else 0), BF, 3.25)
    slab(f"Interior_BridgeRear{sx}", 9.85, 10.0, sx * 1.5 - (0 if sx > 0 else 1.35), sx * 1.5 + (1.35 if sx > 0 else 0), BF - 3.6, 3.25)
slab("Interior_BridgeFront", 16.5, 16.65, -2.7, 2.7, BF, 2.55)
# Konsole vor dem Pilotensitz und Seitenpulte
slab("Interior_Console", 14.6, 16.4, -2.3, 2.3, BF, BF + 0.85, "InteriorTrim")
scr = cube("Interior_ConsoleScreen", (0, 0, 0), (3.6, 0.9, 0.05), mats=("Screen",), bevel=0.0)
scr.rotation_euler = (math.radians(-35), 0, 0)
scr.location = (0, -14.9, BF + 1.0)
for sx in (-1, 1):
    slab(f"Interior_SideDesk{sx}", 11.0, 14.0, sx * 2.0 - 0.35, sx * 2.0 + 0.35, BF, BF + 0.8, "InteriorTrim")
    slab(f"Interior_SideScreen{sx}", 11.2, 13.8, sx * 1.98 - 0.25, sx * 1.98 + 0.25, BF + 0.81, BF + 0.84, "Screen", bevel=0.0)
# Pilotensitz
slab("Interior_SeatBase", 11.15, 11.75, -0.32, 0.32, BF, BF + 0.48, "Seat")
slab("Interior_SeatBack", 10.95, 11.15, -0.32, 0.32, BF + 0.4, BF + 1.35, "Seat")
for sx in (-1, 1):
    slab(f"Interior_SeatArm{sx}", 11.15, 11.7, sx * 0.36 - 0.05, sx * 0.36 + 0.05, BF + 0.48, BF + 0.72, "InteriorTrim")
slab("Interior_BridgeLight", 10.2, 10.35, -1.4, 1.4, 3.15, 3.25, "LightStrip", bevel=0.0)

# ---------- Fenster im Hauptdeck (durch Innenwand und Außenhaut) ----------
WIN_Z0, WIN_Z1, WIN_HALF = -0.15, 1.55, 1.4  # Augenhöhe ca. 0.05, Flügelwurzel endet bei z=-0.25
WINDOWS = [(-1, -8.5), (-1, 0.4), (1, -5.6), (1, 0.4)]  # (Seite, Mitte vorne/hinten)


def hull_x(f, z):
    """Halbe Rumpfbreite bei f und Höhe z (gleiche Superellipse wie der Rumpf)."""
    st = hull_stations
    for k in range(len(st) - 1):
        if st[k][0] <= f <= st[k + 1][0]:
            t = (f - st[k][0]) / (st[k + 1][0] - st[k][0])
            w, h, zc = [st[k][i] + (st[k + 1][i] - st[k][i]) * t for i in (1, 2, 3)]
            u = min(abs(z - zc) / (h / 2), 0.999)
            return w / 2 * (1 - u ** 3.2) ** (1 / 3.2)
    return 6.0


cutters = bpy.data.collections.new("WindowCutters")
scene.collection.children.link(cutters)
for i, (sx, fc) in enumerate(WINDOWS):
    hx = min(hull_x(fc - WIN_HALF, WIN_Z1), hull_x(fc + WIN_HALF, WIN_Z1), hull_x(fc, WIN_Z0))
    outer = max(hull_x(fc - WIN_HALF, 0.05), hull_x(fc + WIN_HALF, 0.05)) + 0.6
    # Schneidkörper: von knapp innerhalb der Innenwand bis hinter die Außenhaut
    x0, x1 = (WALL - 0.1, outer) if sx > 0 else (-outer, -WALL + 0.1)
    c = cube(f"Cut{i}", ((x0 + x1) / 2, -fc, (WIN_Z0 + WIN_Z1) / 2), (x1 - x0, WIN_HALF * 2, WIN_Z1 - WIN_Z0), bevel=0.0)
    for col in list(c.users_collection):
        col.objects.unlink(c)
    cutters.objects.link(c)
    # Laibung (Tunnel von der Innenwand bis zur Außenhaut) und Glas
    xa, xb = sorted((sx * WALL, sx * (hx + 0.02)))
    slab(f"Interior_Win{i}_Sill", fc - WIN_HALF - 0.06, fc + WIN_HALF + 0.06, xa, xb, WIN_Z0 - 0.08, WIN_Z0, "InteriorTrim")
    slab(f"Interior_Win{i}_Top", fc - WIN_HALF - 0.06, fc + WIN_HALF + 0.06, xa, xb, WIN_Z1, WIN_Z1 + 0.08, "InteriorTrim")
    slab(f"Interior_Win{i}_SideA", fc - WIN_HALF - 0.06, fc - WIN_HALF, xa, xb, WIN_Z0, WIN_Z1, "InteriorTrim")
    slab(f"Interior_Win{i}_SideB", fc + WIN_HALF, fc + WIN_HALF + 0.06, xa, xb, WIN_Z0, WIN_Z1, "InteriorTrim")
    gx = sx * (WALL + 0.35)
    slab(f"Interior_Win{i}_Glass", fc - WIN_HALF, fc + WIN_HALF, gx - 0.01, gx + 0.01, WIN_Z0, WIN_Z1, "WindowGlass", bevel=0.0)
    # Außen: oranger Rahmen auf der Haut
    ox = sx * (hx + 0.06)
    for nm, f0, f1, z0, z1 in (("T", fc - WIN_HALF - 0.2, fc + WIN_HALF + 0.2, WIN_Z1, WIN_Z1 + 0.16),
                                ("B", fc - WIN_HALF - 0.2, fc + WIN_HALF + 0.2, WIN_Z0 - 0.16, WIN_Z0),
                                ("A", fc - WIN_HALF - 0.2, fc - WIN_HALF, WIN_Z0, WIN_Z1),
                                ("C", fc + WIN_HALF, fc + WIN_HALF + 0.2, WIN_Z0, WIN_Z1)):
        cube(f"WinFrame{i}{nm}", (ox, -(f0 + f1) / 2, (z0 + z1) / 2), (0.14, f1 - f0, z1 - z0), mats=("Trim",), bevel=0.02)

for target in ("Hull", "Interior_WallL", "Interior_WallR"):
    ob = bpy.data.objects[target]
    mod = ob.modifiers.new("Windows", 'BOOLEAN')
    mod.operation = 'DIFFERENCE'
    mod.operand_type = 'COLLECTION'
    mod.collection = cutters
    try:
        mod.solver = 'EXACT'
        mod.use_hole_tolerant = True
    except Exception as e:
        print("BOOLEAN option", e)
    before = len(ob.data.polygons)
    with bpy.context.temp_override(object=ob, active_object=ob, selected_objects=[ob], selected_editable_objects=[ob]):
        bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    hits = []
    for sx, fc in WINDOWS:
        o = Vector((sx * (WALL + 0.5), -fc, (WIN_Z0 + WIN_Z1) / 2))
        ok, loc, nrm, idx = ob.ray_cast(o, Vector((sx, 0, 0)), distance=4.0)
        hits.append(round(loc.x, 2) if ok else None)
    print("SHIP_BOOL", target, before, "->", len(ob.data.polygons), "Treffer nach außen", hits)
for c in list(cutters.objects):
    bpy.data.objects.remove(c, do_unlink=True)
bpy.data.collections.remove(cutters)
print("SHIP_WINDOWS", len(WINDOWS))

# ---------- Leiter und Deckenluke zum Jäger (der Jäger liegt oben auf dem Rücken) ----------
LF, LX = -3.5, 4.1
for d in (-1, 1):
    slab(f"Interior_LadderRail{d}", LF + d * 0.25 - 0.03, LF + d * 0.25 + 0.03, LX - 0.05, LX + 0.05, DECK, CEIL, "InteriorTrim")
for k in range(1, 11):
    z = DECK + k * 0.3
    slab(f"Interior_LadderRung{k}", LF - 0.25, LF + 0.25, LX - 0.03, LX + 0.03, z - 0.02, z + 0.02, "InteriorTrim")
slab("Interior_HatchFrame", LF - 0.65, LF + 0.65, LX - 0.75, WALL, CEIL - 0.08, CEIL, "Trim")
slab("Interior_Hatch", LF - 0.5, LF + 0.5, LX - 0.6, WALL - 0.05, CEIL - 0.12, CEIL - 0.06, "HullDark")
slab("Interior_HatchLight", LF - 0.08, LF + 0.08, LX - 0.62, LX - 0.5, CEIL - 0.14, CEIL - 0.1, "LightStrip", bevel=0.0)
empty("FighterHatch", (LX - 0.55, -LF, DECK))  # hier steht man zum Einsteigen (Füße)

# ---------- Markierungen für Unity ----------
empty("CockpitCam", (0, -12.0, 3.4))        # Pilotensitz-Augenhöhe auf der Brücke
empty("InteriorSpawn", (0, 0.0, -1.0))      # Mitte des Hauptdecks
empty("PilotSeat", (0, -11.45, 2.5))        # Sitzfläche des Pilotensitzes
empty("BridgeStand", (0, -10.45, 2.05))     # Hier steht man nach dem Aufstehen (Füße)
empty("Hardpoint_1", (-15.0, 13.0, -1.75))   # Flügel links unten
empty("Hardpoint_2", (15.0, 13.0, -1.75))    # Flügel rechts unten
empty("Hardpoint_3", (-3.2, -18.0, -3.2))   # Bug links unten
empty("Hardpoint_4", (3.2, -18.0, -3.2))    # Bug rechts unten

# ---------- Export ----------
bpy.ops.export_scene.fbx(
    filepath=out_path,
    use_selection=False,
    object_types={'MESH', 'EMPTY'},
    apply_scale_options='FBX_SCALE_UNITS',
    axis_forward='-Z',
    axis_up='Y',
    bake_space_transform=True,
    use_mesh_modifiers=True,
    mesh_smooth_type='OFF',
    use_tspace=True,
    add_leaf_bones=False,
)
print(f"SHIP_EXPORT ok {out_path} objects={len(scene.objects)}")
