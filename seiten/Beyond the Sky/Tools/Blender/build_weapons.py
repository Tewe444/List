# Baut die anbaubaren Waffen (Pulslaser, Plasmakanone, Railgun, Raketenwerfer) und exportiert Weapons.fbx.
# Jede Waffe hängt unter ihrem Ankerpunkt (Ursprung = Befestigung), Lauf zeigt nach -Y (in Unity nach vorne, +Z).
# Materialnamen wie beim Schiff (Hull, HullDark, Trim, EngineGlow) – Unity ordnet sie den Schiffsmaterialien zu.
# Aufruf: blender -b --factory-startup --python Tools/Blender/build_weapons.py -- <ausgabe.fbx>

import bpy
import bmesh
import math
import sys
from mathutils import Vector, Matrix

out = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def material(name):
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)


def finish(obj, mat, parent, bevel=0.03):
    obj.data.materials.append(material(mat))
    scene.collection.objects.link(obj)
    obj.parent = parent
    if bevel > 0:
        m = obj.modifiers.new("bevel", 'BEVEL')
        m.width = bevel
        m.segments = 2
        m.limit_method = 'ANGLE'
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def box(name, parent, center, size, mat="HullDark", bevel=0.03):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
    bm.to_mesh(me)
    bm.free()
    return finish(bpy.data.objects.new(name, me), mat, parent, bevel)


def tube(name, parent, center, radius, length, mat="HullDark", radius2=None, segs=20, bevel=0.0):
    """Zylinder entlang Y (Lauf-Richtung)."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=radius,
                          radius2=radius if radius2 is None else radius2, depth=length)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'X'))
    bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
    bm.to_mesh(me)
    bm.free()
    return finish(bpy.data.objects.new(name, me), mat, parent, bevel)


def root(name):
    e = bpy.data.objects.new(name, None)
    scene.collection.objects.link(e)
    return e


def marker(name, parent, loc):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    scene.collection.objects.link(e)
    e.parent = parent
    return e


def pylon(parent, length=1.6):
    box(parent.name + "_Pylon", parent, (0, 0, -0.25), (0.35, length, 0.5), "Hull")


# ---------- Pulslaser: schlank, Kühlrippen, blaue Spulen ----------
w = root("Weapon_Laser")
w.location = (0, 0, 0)
pylon(w)
box("Laser_Body", w, (0, 0.2, -0.75), (0.6, 2.2, 0.55))
for i in range(5):
    box(f"Laser_Fin{i}", w, (0, 0.9 - i * 0.28, -0.75), (0.8, 0.08, 0.7), "Hull", 0.01)
tube("Laser_Barrel", w, (0, -1.9, -0.75), 0.11, 2.4, "HullDark", radius2=0.09)
for i in range(3):
    tube(f"Laser_Coil{i}", w, (0, -1.1 - i * 0.55, -0.75), 0.17, 0.18, "EngineGlow")
tube("Laser_Tip", w, (0, -3.15, -0.75), 0.15, 0.2, "Trim")
marker("Muzzle", w, (0, -3.3, -0.75))

# ---------- Plasmakanone: kurz und dick, grüne Kammer ----------
w = root("Weapon_Plasma")
pylon(w)
box("Plasma_Body", w, (0, 0.3, -0.85), (0.95, 2.0, 0.85))
tube("Plasma_Chamber", w, (0, -0.95, -0.85), 0.42, 0.9, "EngineGlow", segs=24)
tube("Plasma_Ring0", w, (0, -0.6, -0.85), 0.5, 0.14, "Trim", segs=24)
tube("Plasma_Ring1", w, (0, -1.3, -0.85), 0.5, 0.14, "Trim", segs=24)
tube("Plasma_Barrel", w, (0, -2.0, -0.85), 0.3, 1.3, "HullDark", radius2=0.38, segs=24)
marker("Muzzle", w, (0, -2.7, -0.85))

# ---------- Railgun: lange Doppelschiene ----------
w = root("Weapon_Rail")
pylon(w, 2.2)
box("Rail_Body", w, (0, 0.6, -0.8), (0.75, 2.4, 0.7))
box("Rail_RailL", w, (-0.22, -2.0, -0.8), (0.14, 4.2, 0.32), "Hull", 0.02)
box("Rail_RailR", w, (0.22, -2.0, -0.8), (0.14, 4.2, 0.32), "Hull", 0.02)
box("Rail_Core", w, (0, -1.6, -0.8), (0.16, 3.2, 0.12), "EngineGlow", 0.0)
for i in range(4):
    box(f"Rail_Clamp{i}", w, (0, -0.6 - i * 1.0, -0.8), (0.72, 0.14, 0.5), "Trim", 0.01)
marker("Muzzle", w, (0, -4.2, -0.8))

# ---------- Raketenwerfer: Kasten mit 2×2 Rohren ----------
w = root("Weapon_Missile")
pylon(w)
box("Missile_Pod", w, (0, -0.2, -0.95), (1.3, 3.0, 1.1))
box("Missile_Stripe", w, (0, 0.9, -0.95), (1.34, 0.25, 1.14), "Trim", 0.01)
for ix in (-0.3, 0.3):
    for iz in (-0.68, -1.22):
        tube(f"Missile_Tube{ix}{iz}", w, (ix, -1.72, iz), 0.21, 0.12, "HullDark", segs=16)
        tube(f"Missile_Head{ix}{iz}", w, (ix, -1.7, iz), 0.15, 0.1, "Trim", segs=16)
marker("Muzzle", w, (0, -1.9, -0.95))

for o in scene.objects:
    for m in o.modifiers:
        pass
bpy.ops.export_scene.fbx(
    filepath=out, use_selection=False, object_types={'MESH', 'EMPTY'},
    apply_scale_options='FBX_SCALE_UNITS', axis_forward='-Z', axis_up='Y', bake_space_transform=True,
    use_mesh_modifiers=True, mesh_smooth_type='FACE', add_leaf_bones=False)
print("WEAPONS_EXPORT ok", len([o for o in scene.objects if o.type == 'MESH']), "Teile")
