# Piraten-Drohne "Raider": kantiger Keil mit roten Leuchtstreifen, zwei Waffen-Halterungen, eine Düse.
# Nase nach -Y (Unity +Z). Materialnamen: HullDark, Trim, EnemyGlow, EnemyHull.
# Aufruf: blender -b --factory-startup --python Tools/Blender/build_raider.py -- <ausgabe.fbx>

import bpy
import bmesh
import math
import sys
from mathutils import Vector, Matrix

out = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def mat(name):
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)


def obj_from_bm(name, bm, material, bevel=0.06):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    o.data.materials.append(mat(material))
    scene.collection.objects.link(o)
    if bevel > 0:
        m = o.modifiers.new("bevel", 'BEVEL')
        m.width = bevel
        m.segments = 2
        m.limit_method = 'ANGLE'
    return o


def hull_from_points(name, pts, material, bevel=0.06):
    bm = bmesh.new()
    for p in pts:
        bm.verts.new(p)
    bmesh.ops.convex_hull(bm, input=bm.verts)
    return obj_from_bm(name, bm, material, bevel)


def box(name, c, s, material, bevel=0.04):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(s), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(c), verts=bm.verts)
    return obj_from_bm(name, bm, material, bevel)


def tube(name, c, r, length, material, r2=None, segs=20):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r if r2 is None else r2, depth=length)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'X'))
    bmesh.ops.translate(bm, vec=Vector(c), verts=bm.verts)
    return obj_from_bm(name, bm, material, 0)


def empty(name, loc):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    scene.collection.objects.link(e)


# Rumpf: flacher Keil, Nase vorne (-Y)
hull_from_points("Raider_Hull", [
    (0, -7.5, 0.2), (-1.0, -6.5, 0.6), (1.0, -6.5, 0.6), (-0.9, -6.6, -0.4), (0.9, -6.6, -0.4),
    (-2.4, 1.0, 1.2), (2.4, 1.0, 1.2), (-2.6, 1.0, -0.9), (2.6, 1.0, -0.9),
    (-1.8, 4.5, 0.9), (1.8, 4.5, 0.9), (-1.9, 4.5, -0.7), (1.9, 4.5, -0.7),
], "EnemyHull", 0.08)
# Rückenpanzer und Sensorauge
hull_from_points("Raider_Spine", [
    (0, -4.5, 0.6), (-0.9, -1.0, 1.7), (0.9, -1.0, 1.7), (-1.2, 3.8, 1.4), (1.2, 3.8, 1.4),
    (-1.4, -1.0, 0.9), (1.4, -1.0, 0.9), (-1.5, 4.0, 0.8), (1.5, 4.0, 0.8),
], "HullDark", 0.05)
box("Raider_Eye", (0, -4.9, 0.55), (1.4, 0.5, 0.22), "EnemyGlow", 0.02)
# Schräge Flügel (nach hinten gepfeilt, leicht nach unten)
for sx in (-1, 1):
    hull_from_points(f"Raider_Wing{sx}", [
        (sx * 2.2, -1.5, 0.15), (sx * 2.2, 3.5, 0.15), (sx * 2.2, -1.5, -0.35), (sx * 2.2, 3.5, -0.35),
        (sx * 7.0, 3.0, -0.9), (sx * 7.0, 5.0, -0.9), (sx * 7.0, 3.0, -1.15), (sx * 7.0, 5.0, -1.15),
    ], "EnemyHull", 0.04)
    box(f"Raider_WingStripe{sx}", (sx * 4.6, 3.1, -0.38), (3.6, 0.25, 0.06), "EnemyGlow", 0.0)
    hull_from_points(f"Raider_Fin{sx}", [
        (sx * 6.6, 3.2, -0.9), (sx * 6.6, 5.0, -0.9), (sx * 6.9, 4.6, 0.9), (sx * 6.9, 5.2, 0.9),
        (sx * 6.8, 3.2, -0.9), (sx * 6.8, 5.0, -0.9),
    ], "Trim", 0.02)
    empty(f"Hardpoint_{1 if sx < 0 else 2}", (sx * 3.4, 0.0, -0.45))
# Düse
tube("Raider_Nozzle", (0, 4.9, 0.1), 1.1, 1.0, "HullDark", r2=1.3, segs=24)
tube("Raider_NozzleGlow", (0, 5.35, 0.1), 0.85, 0.1, "EnemyGlow", segs=24)
empty("Engine_C", (0, 5.5, 0.1))
empty("CockpitCam", (0, -3.0, 1.2))

bpy.ops.export_scene.fbx(
    filepath=out, use_selection=False, object_types={'MESH', 'EMPTY'},
    apply_scale_options='FBX_SCALE_UNITS', axis_forward='-Z', axis_up='Y', bake_space_transform=True,
    use_mesh_modifiers=True, mesh_smooth_type='FACE', add_leaf_bones=False)
print("RAIDER_EXPORT ok")
