# The Xenobotany Archive: a museum of the Heliovora aboard the Seedbearer, through the hangar's east doorway (playtest:
# "add another room to the carrier ship, attached to the hangar, that's basically a museum with a map of the Heliovora
# outbreak and that's where people can go to hear the documentary and look at all sorts of different exhibits"). Scene
# coordinates like hangar.py. The room: x 552-598 (its west wall is the hangar's hull, the doorway at z 14-20), z 6-46,
# 9 m high; two free-standing exhibit walls down the middle (z 19 and 33, x 560-584), benches facing the documentary
# screen on the west wall, plinths for the specimens. The slides, the map, the screen and the specimens are placed by
# src/client/museum.ts (shared/museum.ts has the layout). Keep in step with shared/museum.ts MUSEUM.
# Run: npm run models -- museum.py   (PREVIEW=1 also renders docs/previews/museum.png)
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh, bpy
from mathutils import Vector as V
from waitlib import clear, export, mat, srgb

DOCS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'docs', 'previews')
PREVIEW = os.environ.get('PREVIEW') == '1'
clear()
scene = bpy.context.scene
X0, X1, Z0, Z1, TOP = 552, 598, 6, 46, 9
PART = [19, 33]  # the exhibit walls' z
PX0, PX1, PTOP = 560, 584, 5.2

FLOOR = mat('MuseumFloor', srgb('#15191e'), rough=.25, metal=.5)
WALL = mat('MuseumWall', srgb('#1c2026'), rough=.6, metal=.2, emit=.06, emit_color=srgb('#1c2026'))
CEIL = mat('MuseumCeiling', srgb('#101317'), rough=.7)
TRIM = mat('MuseumTrim', srgb('#5ff0e6'), rough=.3, emit=3, emit_color=srgb('#5ff0e6'))
LAMP = mat('MuseumLamp', srgb('#fff2d8'), rough=.3, emit=4, emit_color=srgb('#fff2d8'))
PLINTH = mat('MuseumPlinth', srgb('#2a2f36'), rough=.35, metal=.6)
BENCH = mat('MuseumBench', srgb('#3a3226'), rough=.6, metal=.1)
parts, colliders = [], []


MIRROR = [False]  # building the Species Showcase: every x mirrored about the hangar's middle (x = 512)


def box(name, x0, x1, z0, z1, y0, y1, m, collide=False):
    if MIRROR[0]:
        x0, x1 = 1024 - x1, 1024 - x0
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = V(((x0 + x1) / 2 + v.co.x * (x1 - x0), (z0 + z1) / 2 + v.co.y * (z1 - z0), (y0 + y1) / 2 + v.co.z * (y1 - y0)))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    me.materials.append(m)
    parts.append(o)
    if collide:
        c = o.copy()
        c.data = o.data.copy()
        c.name = name + '_collider'
        scene.collection.objects.link(c)
        colliders.append(c)
    return o


def cyl(name, x, z, r, y0, y1, m, collide=False, seg=32):
    if MIRROR[0]:
        x = 1024 - x
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=y1 - y0)
    for v in bm.verts:
        v.co = V((x + v.co.x, z + v.co.y, (y0 + y1) / 2 + v.co.z))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    me.materials.append(m)
    parts.append(o)
    if collide:
        c = o.copy()
        c.data = o.data.copy()
        c.name = name + '_collider'
        scene.collection.objects.link(c)
        colliders.append(c)
    return o


def build():
    # the hall (its west wall is the hangar's hull; the floor runs on under the passage)
    box('floor', X0, X1, Z0, Z1, -0.6, 0, FLOOR, True)
    box('ceiling', X0, X1, Z0, Z1, TOP, TOP + 0.6, CEIL)
    box('south', X0, X1, Z0 - 0.6, Z0, 0, TOP, WALL, True)
    box('north', X0, X1, Z1, Z1 + 0.6, 0, TOP, WALL, True)
    box('east', X1, X1 + 0.6, Z0 - 0.6, Z1 + 0.6, 0, TOP, WALL, True)
    # cyan light along the foot and the head of every wall
    for z, d in ((Z0, 1), (Z1, -1)):
        box('trimFoot', X0, X1, z + d * 0.02 - 0.03, z + d * 0.02 + 0.03, 0.08, 0.14, TRIM)
        box('trimHead', X0, X1, z + d * 0.02 - 0.03, z + d * 0.02 + 0.03, TOP - 0.3, TOP - 0.24, TRIM)
    box('trimFoot', X1 - 0.05, X1 - 0.01, Z0, Z1, 0.08, 0.14, TRIM)
    box('trimHead', X1 - 0.05, X1 - 0.01, Z0, Z1, TOP - 0.3, TOP - 0.24, TRIM)
    # the exhibit walls down the middle, cyan-capped
    for z in PART:
        box('exhibitWall', PX0, PX1, z - 0.2, z + 0.2, 0, PTOP, WALL, True)
        box('exhibitCap', PX0, PX1, z - 0.22, z + 0.22, PTOP, PTOP + 0.08, TRIM)
    # ceiling lamps over the walkways
    for z in (12.5, 26, 39.5):
        for x in range(557, 594, 8):  # (to 598 ran a lamp 2 m through the east wall)
            box('lamp', x, x + 4, z - 1, z + 1, TOP - 0.05, TOP, LAMP)
    # benches facing the documentary screen (west wall, z 28-42)
    for i, x in enumerate((556.5, 559.5)):
        box('bench', x - 0.35, x + 0.35, 29, 41, 0, 0.45, BENCH, True)
    # plinths: the canopy model before the map, the tendril tank by the door, cases at the exhibit walls' ends
    cyl('plinthCanopy', 590, 26, 1.6, 0, 0.9, PLINTH, True)
    cyl('plinthRing', 590, 26, 1.65, 0.86, 0.94, TRIM)
    box('plinthTank', 555, 559, 8, 11, 0, 0.8, PLINTH, True)
    for z in PART:
        box('plinthCase', PX1 + 0.6, PX1 + 2.4, z - 0.9, z + 0.9, 0, 0.9, PLINTH, True)


build()
xs = [v.co.x for o in parts for v in o.data.vertices]
print('CHECK museum x', round(min(xs)), round(max(xs)))
assert min(xs) >= X0 - 0.01 and max(xs) <= X1 + 0.61, (min(xs), max(xs))

if PREVIEW:
    try:
        scene.render.engine = 'BLENDER_EEVEE'
    except TypeError:
        pass
    scene.eevee.use_bloom = True
    scene.render.resolution_x, scene.render.resolution_y = 1100, 620
    for c in colliders:
        c.hide_render = True
    for x, z in ((566, 12), (590, 26), (566, 40)):
        ld = bpy.data.lights.new('l', 'POINT'); ld.energy = 30000
        lo = bpy.data.objects.new('l', ld); lo.location = (x, z, 7); scene.collection.objects.link(lo)
    cd = bpy.data.cameras.new('c'); cd.lens = 18
    cam = bpy.data.objects.new('c', cd); scene.collection.objects.link(cam); scene.camera = cam
    cam.location = (553.5, 17, 2.2)
    cam.rotation_euler = (V((590, 26, 2.5)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    os.makedirs(DOCS, exist_ok=True)
    scene.render.filepath = os.path.join(DOCS, 'museum.png')
    bpy.ops.render.render(write_still=True)

export('museum.glb', parts + colliders)
# the Species Showcase: the same hall, mirrored to the hangar's west side
for o in parts + colliders:
    o.select_set(False)
first = len(parts)
done_parts, done_cols = list(parts), list(colliders)
parts.clear()
colliders.clear()
MIRROR[0] = True
build()
export('museum_west.glb', parts + colliders)
