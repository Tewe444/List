# Baut das Flugboot "Möwe" (ca. 8,5 m) für Wasserwelten und exportiert es als FBX für Unity.
# Aufruf:  blender -b --factory-startup --python Tools/Blender/build_boat.py -- <ausgabe.fbx>
#
# Achsen wie beim Schiff: Bug zeigt nach -Y, oben ist +Z (in Unity: Bug +Z, oben +Y).
# Die Flügel (alles, was mit Wing_L / Wing_R beginnt) klappt Unity um die Scharniere
# WingHinge_L / WingHinge_R hoch. Engine_L / Engine_R / Engine_C markieren die Düsenausgänge.
# Materialnamen entsprechen denen der Korvette; Unity übernimmt deren Materialien.

import bpy
import bmesh
import math
import sys
from mathutils import Vector, Matrix

argv = sys.argv
out_path = argv[argv.index("--") + 1] if "--" in argv else "boat.fbx"

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
MATS = {}
for name, col in (("Hull", (0.9, 0.9, 0.92)), ("HullDark", (0.12, 0.13, 0.15)), ("Trim", (0.95, 0.45, 0.1)),
                  ("WindowGlass", (0.5, 0.7, 0.85)), ("Seat", (0.1, 0.1, 0.11)), ("Screen", (0.2, 0.6, 1.0)),
                  ("EngineGlow", (0.4, 0.7, 1.0)), ("NavRed", (1, 0.1, 0.05)), ("NavGreen", (0.1, 1, 0.2)),
                  ("InteriorTrim", (0.3, 0.32, 0.35))):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*col, 1.0)
    MATS[name] = m


def finish(bm, name, mats, subdiv=0, bevel=0.0, smooth=True, sharp=40):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(MATS[m])
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    for p in me.polygons:
        p.use_smooth = smooth
    if bevel > 0:
        b = ob.modifiers.new("Bevel", 'BEVEL')
        b.width = bevel
        b.segments = 3
        b.limit_method = 'ANGLE'
        b.angle_limit = math.radians(30)
        b.harden_normals = True
    if subdiv > 0:
        s = ob.modifiers.new("Subdiv", 'SUBSURF')
        s.levels = subdiv
        s.render_levels = subdiv
    wn = ob.modifiers.new("Normals", 'WEIGHTED_NORMAL')
    wn.keep_sharp = True
    me.set_sharp_from_angle(angle=math.radians(sharp))
    return ob


def empty(name, loc):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    scene.collection.objects.link(e)
    return e


def P(f, x, z):
    """Punkt: f nach vorne (Bug), x nach rechts, z nach oben."""
    return (x, -f, z)


def cube(name, center, size, mat, bevel=0.02, rot=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if rot is not None:
        bmesh.ops.rotate(bm, cent=Vector((0, 0, 0)), matrix=rot, verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
    return finish(bm, name, (mat,), bevel=bevel)


def cyl_y(name, f0, f1, x, z, r0, r1, mat, segs=48, cap=True, bevel=0.0):
    """Rotationskörper entlang der Längsachse von f0 (hinten) nach f1 (vorne)."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, segments=segs, radius1=r0, radius2=r1, depth=abs(f1 - f0))
    bmesh.ops.rotate(bm, cent=Vector((0, 0, 0)), matrix=Matrix.Rotation(math.radians(90), 3, 'X'), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(P((f0 + f1) / 2, x, z)), verts=bm.verts)
    return finish(bm, name, (mat,), bevel=bevel)


def lathe(name, profile, x, z, mat, segs=48):
    """Rotationskörper aus (f, r)-Profil entlang der Längsachse (für Raketen und Düsen)."""
    bm = bmesh.new()
    rings = []
    for f, r in profile:
        ring = []
        for i in range(segs):
            a = i / segs * math.tau
            ring.append(bm.verts.new(P(f, x + math.cos(a) * r, z + math.sin(a) * r)))
        rings.append(ring)
    for k in range(len(rings) - 1):
        a, b = rings[k], rings[k + 1]
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return finish(bm, name, (mat,), sharp=60)


# ---------- Rumpf: V-Boden, ausgestellte Bordwand, gewölbtes Deck ----------
# (f, halbe Breite, Kiel-z, Deck-z)
STATIONS = [(-4.2, 1.18, -0.28, 0.56), (-3.4, 1.28, -0.4, 0.6), (-2.0, 1.34, -0.5, 0.63), (-0.4, 1.34, -0.52, 0.65),
            (1.2, 1.22, -0.48, 0.66), (2.4, 0.98, -0.38, 0.66), (3.3, 0.66, -0.22, 0.64), (3.95, 0.3, -0.02, 0.6),
            (4.3, 0.06, 0.22, 0.56)]


def section(b, zk, zt):
    """Querschnitt einer Seite vom Kiel bis zur Deckmitte (x >= 0)."""
    dead = math.tan(math.radians(18))
    chine_x = b * 0.82
    chine_z = zk + chine_x * dead
    pts = [(0.0, zk), (b * 0.3, zk + b * 0.3 * dead), (b * 0.6, zk + b * 0.6 * dead), (chine_x, chine_z),
           (b * 0.9, chine_z + 0.04), (b * 0.97, chine_z + (zt - chine_z) * 0.45), (b, zt - 0.12),
           (b * 0.96, zt - 0.01), (b * 0.6, zt + 0.06), (b * 0.25, zt + 0.09), (0.0, zt + 0.1)]
    return pts


bm = bmesh.new()
rings = []
for f, b, zk, zt in STATIONS:
    half = section(b, zk, zt)
    ring = [P(f, x, z) for x, z in half] + [P(f, -x, z) for x, z in reversed(half[1:-1])]
    rings.append([bm.verts.new(v) for v in ring])
n = len(rings[0])
for k in range(len(rings) - 1):
    a, c = rings[k], rings[k + 1]
    for i in range(n):
        j = (i + 1) % n
        face = bm.faces.new((a[i], a[j], c[j], c[i]))
bm.faces.new(list(reversed(rings[0])))  # Spiegel (Heck)
bm.faces.new(rings[-1])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
for face in bm.faces:
    cz = face.calc_center_median().z
    face.material_index = 1 if cz < -0.12 else 0
hull = finish(bm, "Hull", ("Hull", "HullDark"), subdiv=2, sharp=70)

# Zierstreifen und Scheuerleiste entlang der Bordwand
for side in (-1, 1):
    pts = []
    for f, b, zk, zt in STATIONS[:-1]:
        pts.append(P(f, side * (b + 0.012), zt - 0.2))
    bm = bmesh.new()
    vs = []
    for p in pts:
        v0 = bm.verts.new(p)
        v1 = bm.verts.new((p[0], p[1], p[2] + 0.07))
        vs.append((v0, v1))
    for k in range(len(vs) - 1):
        a, c = vs[k], vs[k + 1]
        bm.faces.new((a[0], c[0], c[1], a[1]) if side > 0 else (a[1], c[1], c[0], a[0]))
    st = finish(bm, f"Stripe{side}", ("Trim",), subdiv=1)
    st.modifiers.new("Dicke", 'SOLIDIFY').thickness = 0.015

# Spritzkante am Bug und Trittfläche am Heck
cube("SwimDeck", P(-4.35, 0, 0.02), (2.0, 0.35, 0.08), "HullDark", bevel=0.02)

# ---------- Cockpit: Glaskuppel mit Rahmen, zwei Sitze, Armaturenbrett ----------
bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=1.0, location=(0, 0, 0))
canopy = bpy.context.active_object
canopy.name = "Canopy"
bm = bmesh.new()
bm.from_mesh(canopy.data)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.05], context='VERTS')
bmesh.ops.scale(bm, vec=Vector((0.92, 1.9, 0.78)), verts=bm.verts)
bmesh.ops.translate(bm, vec=Vector(P(0.6, 0, 0.72)), verts=bm.verts)
bm.to_mesh(canopy.data)
bm.free()
canopy.data.materials.append(MATS["WindowGlass"])
for p in canopy.data.polygons:
    p.use_smooth = True
canopy.modifiers.new("Dicke", 'SOLIDIFY').thickness = 0.02

# Rahmen: Ring am Fuß der Kuppel und ein Bügel in der Mitte
bpy.ops.mesh.primitive_torus_add(major_radius=1.0, minor_radius=0.035, major_segments=96, minor_segments=12, location=(0, 0, 0))
ring = bpy.context.active_object
ring.name = "CanopyFrame"
ring.scale = (0.93, 1.91, 1.0)
ring.location = P(0.6, 0, 0.73)
ring.data.materials.append(MATS["InteriorTrim"])
bpy.ops.mesh.primitive_torus_add(major_radius=1.0, minor_radius=0.03, major_segments=64, minor_segments=10, location=(0, 0, 0))
arch = bpy.context.active_object
arch.name = "CanopyArch"
bm = bmesh.new()
bm.from_mesh(arch.data)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y < -0.02], context='VERTS')
bm.to_mesh(arch.data)
bm.free()
arch.rotation_euler = (math.radians(90), 0, 0)
arch.scale = (0.93, 0.79, 1.0)
arch.location = P(0.3, 0, 0.72)
arch.data.materials.append(MATS["InteriorTrim"])
for o in (ring, arch):
    for p in o.data.polygons:
        p.use_smooth = True

cube("CockpitFloor", P(0.5, 0, 0.6), (1.5, 2.8, 0.06), "HullDark", bevel=0.01)
for k, f in enumerate((1.0, -0.2)):
    cube(f"SeatBase{k}", P(f, 0, 0.7), (0.62, 0.6, 0.18), "Seat", bevel=0.05)
    cube(f"SeatBack{k}", P(f - 0.32, 0, 0.98), (0.6, 0.12, 0.55), "Seat", bevel=0.05,
         rot=Matrix.Rotation(math.radians(-12), 3, 'X'))
    cube(f"SeatHead{k}", P(f - 0.36, 0, 1.3), (0.36, 0.1, 0.18), "Seat", bevel=0.04)
    cube(f"SeatStripe{k}", P(f - 0.27, 0, 1.06), (0.62, 0.02, 0.05), "Trim", bevel=0.0,
         rot=Matrix.Rotation(math.radians(-12), 3, 'X'))
cube("Dash", P(1.9, 0, 0.82), (1.3, 0.35, 0.22), "HullDark", bevel=0.04, rot=Matrix.Rotation(math.radians(20), 3, 'X'))
cube("DashScreen", P(1.82, 0, 0.95), (0.9, 0.02, 0.16), "Screen", bevel=0.0, rot=Matrix.Rotation(math.radians(20), 3, 'X'))
cyl_y("Stick", 1.45, 1.47, 0, 0.95, 0.025, 0.025, "InteriorTrim", segs=12)
cube("StickPost", P(1.46, 0, 0.85), (0.05, 0.05, 0.22), "InteriorTrim", bevel=0.01)

# ---------- Raketenantriebe: zwei Gondeln und ein Hauptantrieb ----------
for side, nm in ((-1, "L"), (1, "R")):
    x = side * 1.2
    lathe(f"Pod_{nm}", [(0.45, 0.0), (0.4, 0.07), (0.25, 0.16), (0.0, 0.23), (-0.6, 0.26), (-1.8, 0.26), (-2.2, 0.24),
                         (-2.3, 0.22)], x, 0.9, "Hull")
    lathe(f"PodNozzle_{nm}", [(-2.28, 0.2), (-2.4, 0.18), (-2.62, 0.24), (-2.66, 0.25)], x, 0.9, "HullDark")
    lathe(f"PodRing_{nm}", [(-1.95, 0.265), (-2.05, 0.265)], x, 0.9, "Trim")
    lathe(f"PodRing2_{nm}", [(-0.2, 0.265), (-0.26, 0.265)], x, 0.9, "Trim")
    cyl_y(f"PodGlow_{nm}", -2.6, -2.58, x, 0.9, 0.19, 0.19, "EngineGlow", segs=32)
    cube(f"Pylon_{nm}", P(-1.1, side * 1.1, 0.72), (0.12, 1.3, 0.2), "HullDark", bevel=0.03)
    # Lufteinlässe vorne an der Gondel
    cube(f"Intake_{nm}", P(-0.3, x + side * 0.2, 0.92), (0.06, 0.35, 0.12), "HullDark", bevel=0.02)
    empty(f"Engine_{nm}", P(-2.66, x, 0.9))
lathe("MainNozzle", [(-4.15, 0.3), (-4.25, 0.26), (-4.55, 0.38), (-4.6, 0.4)], 0, 0.2, "HullDark")
lathe("MainRing", [(-4.1, 0.33), (-4.17, 0.33)], 0, 0.2, "Trim")
cyl_y("MainGlow", -4.52, -4.5, 0, 0.2, 0.32, 0.32, "EngineGlow", segs=40)
empty("Engine_C", P(-4.6, 0, 0.2))

# Seitenleitwerk mit Streifen
bm = bmesh.new()
prof = [P(-4.0, 0, 0.66), P(-2.6, 0, 0.7), P(-3.7, 0, 1.75), P(-4.25, 0, 1.75)]
vs = [bm.verts.new(p) for p in prof]
bm.faces.new(vs)
fin = finish(bm, "Fin", ("Hull",), bevel=0.0)
fin.modifiers.new("Dicke", 'SOLIDIFY').thickness = 0.08
fin.modifiers["Dicke"].offset = 0.0
cube("FinStripe", P(-3.92, 0, 1.55), (0.1, 0.55, 0.08), "Trim", bevel=0.01, rot=Matrix.Rotation(math.radians(-8), 3, 'X'))

# ---------- Flügel: Profil, Pfeilung, Winglets, Positionslichter ----------
def airfoil(chord, thick, n=14):
    """Halbwegs echtes Tragflächenprofil (NACA-ähnlich), Vorderkante bei 0, Hinterkante bei -chord."""
    top, bot = [], []
    for i in range(n + 1):
        t = i / n
        xc = (1 - math.cos(t * math.pi)) / 2
        y = 5 * thick * (0.2969 * math.sqrt(xc) - 0.126 * xc - 0.3516 * xc ** 2 + 0.2843 * xc ** 3 - 0.1036 * xc ** 4)
        top.append((-xc * chord, y * chord))
        bot.append((-xc * chord, -y * chord * 0.6))
    return top + list(reversed(bot[1:-1]))


for side, nm in ((-1, "L"), (1, "R")):
    root_x, tip_x = side * 1.5, side * 4.6
    root_f, tip_f = 0.7, -1.2  # Vorderkante
    zr, zt = 0.62, 0.72
    bm = bmesh.new()
    rings = []
    steps = 6
    for k in range(steps + 1):
        u = k / steps
        x = root_x + (tip_x - root_x) * u
        f_le = root_f + (tip_f - root_f) * u
        chord = 2.5 + (1.0 - 2.5) * u
        z = zr + (zt - zr) * u
        rings.append([bm.verts.new(P(f_le + px, x, z + pz)) for px, pz in airfoil(chord, 0.13 - 0.04 * u)])
    m = len(rings[0])
    for k in range(steps):
        a, c = rings[k], rings[k + 1]
        for i in range(m):
            j = (i + 1) % m
            bm.faces.new((a[i], a[j], c[j], c[i]) if side > 0 else (a[i], c[i], c[j], a[j]))
    bm.faces.new(rings[0] if side > 0 else list(reversed(rings[0])))
    bm.faces.new(list(reversed(rings[-1])) if side > 0 else rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    finish(bm, f"Wing_{nm}", ("Hull",), subdiv=1, sharp=50)
    # orange Spitze, Winglet, Positionslicht, Klappe
    cube(f"Wing_{nm}_TipStripe", P(-1.75, tip_x - side * 0.35, 0.74), (0.5, 1.05, 0.06), "Trim", bevel=0.01)
    bm = bmesh.new()
    wl = [P(-1.2, tip_x, 0.72), P(-2.25, tip_x, 0.72), P(-2.45, tip_x + side * 0.15, 1.35), P(-1.95, tip_x + side * 0.15, 1.35)]
    bm.faces.new([bm.verts.new(p) for p in wl])
    w = finish(bm, f"Wing_{nm}_Winglet", ("Hull",))
    w.modifiers.new("Dicke", 'SOLIDIFY').thickness = 0.06
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=0.06, location=P(-1.35, tip_x + side * 0.03, 0.75))
    nav = bpy.context.active_object
    nav.name = f"Wing_{nm}_Nav"
    nav.data.materials.append(MATS["NavGreen" if side < 0 else "NavRed"])  # Unity spiegelt x: Blender -x = Steuerbord
    cube(f"Wing_{nm}_Flap", P(-1.5, (root_x + tip_x) * 0.5 + side * 0.2, 0.66), (1.6, 0.35, 0.04), "HullDark", bevel=0.01,
         rot=Matrix.Rotation(math.radians(side * 3), 3, 'Y'))
    empty(f"WingHinge_{nm}", P(-0.4, root_x, 0.66))

# Halterung der Flügel (bleibt am Rumpf)
for side in (-1, 1):
    cube(f"WingRoot{side}", P(-0.4, side * 1.3, 0.64), (0.42, 2.4, 0.14), "HullDark", bevel=0.04)

# Lackierung: Kennung auf dem Bug
cube("BowMark", P(2.7, 0, 0.73), (0.5, 0.5, 0.01), "Trim", bevel=0.0)

bpy.ops.export_scene.fbx(
    filepath=out_path, use_selection=False, object_types={'MESH', 'EMPTY'},
    apply_scale_options='FBX_SCALE_UNITS', axis_forward='-Z', axis_up='Y', bake_space_transform=True,
    use_mesh_modifiers=True, mesh_smooth_type='OFF', use_tspace=True, add_leaf_bones=False,
)
tris = sum(len(o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.loop_triangles) for o in scene.objects if o.type == 'MESH')
print(f"BOAT_EXPORT ok {out_path} objects={len(scene.objects)} tris~{tris}")
