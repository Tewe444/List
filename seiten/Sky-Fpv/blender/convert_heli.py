# Sky FPV – Helikopter aus dem vom Nutzer gelieferten Modell (blender/src/mh6_little_bird.glb):
# drehen (Nase +Y), auf echte Größe skalieren (Rotor-Ø ~8,3 m), Ursprung unter den Rotormast,
# Haupt-/Heckrotor und die 5 Blätter als eigene Knoten abtrennen, Leuchteffekt (Emission) entfernen,
# rot/gelbe Farbflecken der Textur entsättigen, Kanzel als neutrales Glas.
# Aufruf:  blender -b --factory-startup -P convert_heli.py [-- preview_dir]
import bpy, bmesh, math, os, sys, json
import numpy as np
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import material, b2t, MODELS, ensure_dir

SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src', 'mh6_little_bird.glb')
OUT = ensure_dir(os.path.join(MODELS, 'heli'))
S = 3.3                                    # Modell-Einheit -> Meter
PREV = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else None

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
R = Matrix.Rotation(math.radians(-45), 4, 'Z')

# ---- Material: kein Leuchten, Textur ohne rot/gelbe Flecken
img = bpy.data.images['Image_0']
px = np.array(img.pixels[:], dtype=np.float32).reshape(-1, 4)
rgb = px[:, :3]
mx, mn = rgb.max(1), rgb.min(1)
sat = (mx - mn) / np.maximum(mx, 1e-4)
warm = (rgb[:, 0] >= rgb[:, 2]) & (rgb[:, 0] > rgb[:, 1] * 0.8) & (sat > 0.25)     # rot .. gelb
grey = (rgb * np.array([0.3, 0.59, 0.11], dtype=np.float32)).sum(1, keepdims=True)
k = np.clip((sat[:, None] - 0.25) / 0.25, 0, 1) * warm[:, None]
rgb[:] = rgb * (1 - k) + grey * k
px[:, :3] = rgb
img.pixels[:] = px.ravel()
img.pack()
body_mat = bpy.data.materials['mat_0-ah6.jpg']
body_mat.name = 'MH_Body'
nt = body_mat.node_tree
b = [n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'][0]
for l in list(nt.links):
    if l.to_node == b and l.to_socket.name.startswith('Emission'):
        nt.links.remove(l)
b.inputs['Emission Strength'].default_value = 0.0
b.inputs['Emission Color'].default_value = (0, 0, 0, 1)
b.inputs['Roughness'].default_value = 0.55
glass = material('H_Glass', '#24333b', 0.04, 0.2)

# ---- alles in eine Welt-Geometrie (Meter, Nase +Y) holen
def world_bm(name):
    o = bpy.data.objects[name]
    bm = bmesh.new(); bm.from_mesh(o.data)
    bm.transform(Matrix.Scale(S, 4) @ R @ o.matrix_world)
    return bm

body = world_bm('Object_2')
canopy = world_bm('Object_3')

def components(bm):
    bm.verts.ensure_lookup_table()
    seen, comps = set(), []
    for v in bm.verts:
        if v.index in seen: continue
        st, comp = [v], []
        seen.add(v.index)
        while st:
            a = st.pop(); comp.append(a)
            for e in a.link_edges:
                o = e.other_vert(a)
                if o.index not in seen: seen.add(o.index); st.append(o)
        comps.append(comp)
    return comps

comps = components(body)
info = []
for c in comps:
    P = [v.co for v in c]
    lo = Vector([min(p[i] for p in P) for i in range(3)]); hi = Vector([max(p[i] for p in P) for i in range(3)])
    info.append((c, lo, hi))

HUB0 = Vector((0.0, 0.14 * S, 0.38 * S))          # aus Seitenansicht, wird unten verfeinert
TR0 = Vector((-0.1 * S, -1.235 * S, 0.1 * S))
rotor, tail = [], []
for c, lo, hi in info:
    ctr = (lo + hi) / 2
    hd = max(Vector((p.co.x - HUB0.x, p.co.y - HUB0.y)).length for p in c)
    ext = max(hi.x - lo.x, hi.y - lo.y)
    if hd < 1.32 * S and (lo.z > 0.315 * S or (ext > 0.4 * S and lo.z > 0.2 * S)):
        rotor.append(c)
    elif (ctr - TR0).length < 0.3 * S and hi.x < -0.085 * S:
        tail.append(c)

def bbox(cs):
    P = [v.co for c in cs for v in c]
    return Vector([min(p[i] for p in P) for i in range(3)]), Vector([max(p[i] for p in P) for i in range(3)])

# Nabe: Mittelpunkt der Rotorteile nahe der Achse
near = [c for c in rotor if max(Vector((v.co.x - HUB0.x, v.co.y - HUB0.y)).length for v in c) < 0.12 * S]
lo, hi = bbox(near or rotor)
HUB = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, (lo.z + hi.z) / 2))
tlo, thi = bbox(tail)
TR = (tlo + thi) / 2
print('[heli] rotorteile', len(rotor), 'heckrotorteile', len(tail), 'HUB', HUB, 'TR', TR, 'tr-ext', thi - tlo)

# Blätter: lange Teile, nach Azimut gruppiert
blades, hubparts = {}, []
for c in rotor:
    far = max(c, key=lambda v: Vector((v.co.x - HUB.x, v.co.y - HUB.y)).length)
    r = Vector((far.co.x - HUB.x, far.co.y - HUB.y)).length
    if r > 0.5 * S:
        az = math.degrees(math.atan2(far.co.y - HUB.y, far.co.x - HUB.x)) % 360
        key = next((k for k in blades if min(abs(k - az), 360 - abs(k - az)) < 20), az)
        blades.setdefault(key, []).append(c)
    else:
        hubparts.append(c)
print('[heli] blaetter', sorted(round(k) for k in blades), 'radius', max(Vector((v.co.x - HUB.x, v.co.y - HUB.y)).length for cs in blades.values() for c in cs for v in c))

# ---- Ursprung: unter dem Mast, Höhe = Schwerpunkt (Mitte zwischen Kufenunterkante und Kabinendach)
allP = [v.co for v in body.verts]
zmin = min(p.z for p in allP)
CG = Vector((0.0, HUB.y, zmin + 1.45))
print('[heli] kufen-unterkante relativ zum CG', zmin - CG.z)

def make_obj(name, cs_or_bm, mat, origin, rotz=0.0):
    if isinstance(cs_or_bm, list):
        keep = set(v.index for c in cs_or_bm for v in c)
        bm = body.copy()
        bm.verts.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.index not in keep], context='VERTS')
    else:
        bm = cs_or_bm
    bm.transform(Matrix.Rotation(-rotz, 4, 'Z') @ Matrix.Translation(-origin))
    me = bpy.data.meshes.new(name); bm.to_mesh(me)
    for p in me.polygons: p.use_smooth = False
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob

def export(objs, fn):
    for o in bpy.context.scene.objects: o.select_set(False)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, fn), export_format='GLB', use_selection=True, export_apply=True, export_yup=True)

# Original-Steuerknüppel (starr) entfernen -> werden durch bewegliche ersetzt (heli_cyclic/-collective/-pedal)
STICKS = [0.415, -0.27]
def in_box(lo, hi, x0, x1, y0, y1, z0, z1):
    return x0 <= lo.x and hi.x <= x1 and y0 <= lo.y and hi.y <= y1 and z0 <= lo.z and hi.z <= z1
removed = []
for c, lo, hi in info:
    l, h = lo - CG, hi - CG
    if any(in_box(l, h, cx - 0.065, cx + 0.065, 0.84, 1.18, -0.62, 0.22) for cx in STICKS):
        removed.append(c)
print('[heli] entfernte Stick-Teile', len(removed))

rotor_ids = set(v.index for c in rotor + tail + removed for v in c)
static = [c for c, lo, hi in info if c[0].index not in rotor_ids]

for o in list(bpy.data.objects): bpy.data.objects.remove(o)
ob_body = make_obj('Body', static, body_mat, CG)
canopy.transform(Matrix.Translation(-CG))
me = bpy.data.meshes.new('Canopy'); canopy.to_mesh(me); me.materials.append(glass)
ob_can = bpy.data.objects.new('Canopy', me); bpy.context.scene.collection.objects.link(ob_can)
export([ob_body, ob_can], 'mh_body.glb')

objs = [make_obj('Hub', hubparts, body_mat, HUB)]
for i, (az, cs) in enumerate(sorted(blades.items())):
    o = make_obj('Blade%d' % i, cs, body_mat, HUB, math.radians(az))   # lokales +X = Blattrichtung
    o.rotation_euler[2] = math.radians(az)
    objs.append(o)
export(objs, 'mh_rotor.glb')
export([make_obj('Tail', tail, body_mat, TR)], 'mh_tail.glb')

meta = {'hub': b2t(HUB - CG), 'tr': b2t(TR - CG), 'blades': len(blades), 'skid': zmin - CG.z,
        'eye': b2t(Vector((0.415, 0.72, 0.47))), 'cyclics': [b2t(Vector((cx, 0.92, -0.58))) for cx in STICKS],
        'collective': b2t(Vector((0.17, 0.5, -0.4))),
        'pedals': [b2t(Vector((cx + dx, 1.3, -0.6))) for cx in STICKS for dx in (-0.1, 0.1)],
        'R': max(Vector((v.co.x - HUB.x, v.co.y - HUB.y)).length for cs in blades.values() for c in cs for v in c)}
json.dump(meta, open(os.path.join(OUT, 'mh_body.json'), 'w'))
for fn in ('mh_rotor.json', 'mh_tail.json'):
    json.dump({'colliders': []}, open(os.path.join(OUT, fn), 'w'))
print('[heli] meta', meta)

if PREV:
    sc = bpy.context.scene
    ob_can.hide_render = True
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.color_type = 'TEXTURE'
    sc.render.resolution_x, sc.render.resolution_y = 1000, 1000
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.0
    for o in objs[1:]: o.hide_render = True
    objs[0].hide_render = True
    for nm, loc, rot in (('top', (0, 1.3, 6), (0, 0, 0)), ('sidec', (6, 1.3, 0.0), (90, 0, 90))):
        cam.location = loc; cam.rotation_euler = [math.radians(a) for a in rot]
        sc.render.filepath = os.path.join(PREV, nm + '.png'); bpy.ops.render.render(write_still=True)
