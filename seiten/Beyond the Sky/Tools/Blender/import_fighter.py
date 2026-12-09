# Bringt das Jäger-Modell (Tools/Models/space_fighter.glb) für Unity in Form:
# Nase nach -Y (Unity +Z), Mitte im Ursprung, Texturen als PNG (Unity-Format),
# Markierungen für Kamera, Triebwerke und Waffen-Halterungen. Export als FBX.
# Aufruf: blender -b --factory-startup --python Tools/Blender/import_fighter.py -- <glb> <ausgabe.fbx> <texturordner>

import bpy
import bmesh
import math
import os
import sys
import numpy as np
from mathutils import Vector, Matrix

args = sys.argv[sys.argv.index("--") + 1:]
glb, out_fbx, tex_dir = args[0], args[1], args[2]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
scene = bpy.context.scene

# Alle Netze zu einem zusammenfassen (Transformationen anwenden)
meshes = [o for o in scene.objects if o.type == 'MESH']
for o in meshes:
    mw = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = mw
bpy.ops.object.select_all(action='DESELECT')
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.join()
ship = bpy.context.view_layer.objects.active
ship.name = "Fighter"
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in list(scene.objects):
    if o.type == 'EMPTY':
        bpy.data.objects.remove(o)

me = ship.data
co = np.array([v.co[:] for v in me.vertices])
# Ausrichtung geprüft per Draufsicht: Nase mit Kanzel liegt im Original bei -Y, Düse und Leitwerk bei +Y.
front_is_plus_y = False
co = np.array([v.co[:] for v in me.vertices])
center = (co.max(0) + co.min(0)) / 2
me.transform(Matrix.Translation(Vector((-center[0], -center[1], -center[2]))))
co = co - center
mn, mx = co.min(0), co.max(0)
print("FIGHTER_BOUNDS", mn.round(2).tolist(), mx.round(2).tolist(), "nose_was_plus_y", bool(front_is_plus_y))

# ---------- Texturen nach Rolle speichern ----------
os.makedirs(tex_dir, exist_ok=True)
mat = me.materials[0]
mat.name = "Fighter"
nodes = mat.node_tree.nodes
bsdf = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')


def source_image(socket):
    """Folgt Verbindungen rückwärts bis zu einem Bild."""
    stack = [l.from_node for l in socket.links]
    while stack:
        n = stack.pop()
        if n.type == 'TEX_IMAGE' and n.image:
            return n.image
        for inp in n.inputs:
            stack.extend(l.from_node for l in inp.links)
    return None


def pixels(img):
    a = np.array(img.pixels[:], dtype=np.float32).reshape(img.size[1], img.size[0], 4)
    return a


def save(arr, name):
    h, w, _ = arr.shape
    img = bpy.data.images.new(name, w, h, alpha=True)
    img.pixels = arr.astype(np.float32).ravel()
    img.filepath_raw = os.path.join(tex_dir, name + ".png")
    img.file_format = 'PNG'
    img.save()
    print("FIGHTER_TEX", img.filepath_raw)


base = source_image(bsdf.inputs['Base Color'])
normal = source_image(bsdf.inputs['Normal'])
mr = source_image(bsdf.inputs['Metallic']) or source_image(bsdf.inputs['Roughness'])
emis = source_image(bsdf.inputs['Emission Color']) if 'Emission Color' in bsdf.inputs else None
if base is not None:
    base.colorspace_settings.name = 'sRGB'
    save(pixels(base), "Fighter_Albedo")
if normal is not None:
    normal.colorspace_settings.name = 'Non-Color'
    save(pixels(normal), "Fighter_Normal")
if mr is not None:
    mr.colorspace_settings.name = 'Non-Color'
    p = pixels(mr)
    # glTF: G = Rauheit, B = Metall  →  Unity URP: R = Metall, A = Glätte
    out = np.zeros_like(p)
    out[..., 0] = p[..., 2]
    out[..., 1] = p[..., 2]
    out[..., 2] = p[..., 2]
    out[..., 3] = 1.0 - p[..., 1]
    save(out, "Fighter_MetallicSmooth")
if emis is not None:
    save(pixels(emis), "Fighter_Emission")

# ---------- Markierungen ----------
def empty(name, loc):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    scene.collection.objects.link(e)
    e.parent = ship
    return e


def slice_top(y0, y1, xabs=1.0):
    sel = co[(co[:, 1] > y0) & (co[:, 1] < y1) & (np.abs(co[:, 0]) < xabs)]
    return sel[:, 2].max() if len(sel) else mx[2]


def slice_bottom(y0, y1, xabs=1.0):
    sel = co[(co[:, 1] > y0) & (co[:, 1] < y1) & (np.abs(co[:, 0]) < xabs)]
    return sel[:, 2].min() if len(sel) else mn[2]


L = mx[1] - mn[1]
nose = mn[1]  # Nase bei -Y
# Cockpit: knapp hinter dem vorderen Drittel, unter der höchsten Stelle der Kanzel
cy = nose + L * 0.17  # Kanzel
empty("CockpitCam", (0.0, cy, slice_top(cy - 1.5, cy + 1.5) - 0.45))
# Triebwerke: Heck, Mitte und seitlich nach Masse am Heck
rear = co[co[:, 1] > mx[1] - L * 0.08]
rz = float(np.median(rear[:, 2]))
empty("Engine_C", (0.0, mx[1] - 0.3, rz))  # eine große Düse in der Mitte
# Waffen-Halterungen: an den Flügelspitzen (vorne an den Kanonen) und unter dem Rumpf
tip = co[np.abs(co[:, 0]) > np.abs(co[:, 0]).max() * 0.85]
tip_y = float(np.percentile(tip[:, 1], 40))
tip_z = float(tip[:, 2].min()) - 0.35
tip_x = float(np.abs(tip[:, 0]).max()) - 0.4
empty("Hardpoint_1", (-tip_x * 0.55, tip_y, tip_z))
empty("Hardpoint_2", (tip_x * 0.55, tip_y, tip_z))
hy = nose + L * 0.42
empty("Hardpoint_3", (-1.6, hy, slice_bottom(hy - 1.5, hy + 1.5, 2.5) - 0.3))
empty("Hardpoint_4", (1.6, hy, slice_bottom(hy - 1.5, hy + 1.5, 2.5) - 0.3))

bpy.ops.export_scene.fbx(
    filepath=out_fbx, use_selection=False, object_types={'MESH', 'EMPTY'},
    apply_scale_options='FBX_SCALE_UNITS', axis_forward='-Z', axis_up='Y', bake_space_transform=True,
    use_mesh_modifiers=True, mesh_smooth_type='OFF', use_tspace=True, add_leaf_bones=False,
    path_mode='STRIP', embed_textures=False)
print("FIGHTER_EXPORT ok", len(me.polygons), "Flächen")
