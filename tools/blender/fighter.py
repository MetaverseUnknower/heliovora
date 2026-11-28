# The squadron's two-seat fighter, nose toward Blender -Y (scene +z), about 8 m long, origin at its centre of mass.
#   fighter.glb         an armoured, faceted hull, an angular tandem cockpit (pilot in front, copilot behind), two ribbed
#                       engine nacelles on pylons with radiator fins, thrusters, a fuel tank and an antenna: a working
#                       spacecraft, not a jet (playtest: "more futuristic and industrial and space-faring")
#   fighter_turret.glb  the copilot's twin-barrel turret, pivot at its base, barrels along -Y (scene +z)
# Galaxy Gardeners colours: a cream hull with leaf-green trim; engines and canopy glow cyan.
# Run: npm run models -- fighter.py   (PREVIEW=1 also renders docs/previews/fighter_*.png)
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh, bpy
from mathutils import Vector as V
import numpy as np
from waitlib import clear, export, fbm, image, mat, srgb, strokes

DOCS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'docs', 'previews')
PREVIEW = os.environ.get('PREVIEW') == '1'
clear()
scene = bpy.context.scene
# ---- a worn hull (playtest: "a little more worn down"): cream paint over panels, grime gathered in streaks, scratches
# through to the metal, scorching; box-projected at 4 m to the image
S = 1024
rng = np.random.default_rng(3)
paint = np.array(srgb('#d9d2bf'), np.float32)
tex = np.ones((S, S, 3), np.float32) * paint
# panel lines: an uneven grid of dark seams
seams = np.zeros((S, S), np.float32)
for k in range(0, S, 128):
    seams[max(0, k - 2):k + 2, :] = 1
    seams[:, max(0, k + int(rng.integers(-30, 30)) % S - 2):k + 2] = 1
for _ in range(40):  # some panels split again
    x, y = rng.integers(0, S, 2)
    if rng.random() < .5: seams[y:y + 2, x:min(S, x + 128)] = 1
    else: seams[y:min(S, y + 128), x:x + 2] = 1
grime = np.clip((fbm(S, S, 6, 5, 11) - .45) * 2.2, 0, 1) * .55
streak = np.clip(fbm(S, S, 3, 3, 23, aspect=6) - .5, 0, 1) * .6  # long streaks along the hull
dirt = np.clip(grime + streak, 0, .75)
tex = tex * (1 - dirt[..., None] * .7) + np.array(srgb('#4a4035'))[None, None] * dirt[..., None] * .7
tex = tex * (1 - seams[..., None] * .55)
segs = []
for _ in range(260):  # scratches: short bright strokes through the paint to bare metal
    x, y = rng.uniform(0, S, 2); a = rng.uniform(-.5, .5) + (np.pi / 2 if rng.random() < .3 else 0); l = rng.uniform(6, 40)
    segs.append((x, y, x + np.cos(a) * l, y + np.sin(a) * l))
scr = strokes(S, S, segs, 0.6)
tex = tex * (1 - scr[..., None]) + np.array(srgb('#c9ccd0'))[None, None] * scr[..., None]
scorch = np.clip((fbm(S, S, 4, 4, 41) - .6) * 3, 0, 1)
tex = tex * (1 - scorch[..., None] * .5)
HULL = mat('Hull', (1, 1, 1), image('fighter_hull', np.clip(tex, 0, 1)), rough=.6, metal=.4)
TRIM = mat('Trim', srgb('#3fae5a'), rough=.4, metal=.1, emit=.4, emit_color=srgb('#3fae5a'))
DARK = mat('Dark', srgb('#3a4048'), rough=.45, metal=.75, emit=.05, emit_color=srgb('#3a4048'))
GLASS = mat('Glass', srgb('#0d3440'), rough=.05, metal=.3, emit=1.2, emit_color=srgb('#2fd8e8'))
GLOW = mat('Engine', srgb('#7ff6ff'), rough=.3, emit=8, emit_color=srgb('#5ff0ff'))
# each fighter's own paint (playtest: "different colors showing who is who"): its trim and X-wings in its colour
# (rig.ts TINTS), over the same worn texture; slot 5 is the wings
TINTS = ['#2fe6d0', '#ff9a33', '#7fe04d', '#ff5ab4', '#ffd93f']
WING_BASE = tex
def paint(i):
    c = np.array(srgb(TINTS[i]), np.float32)
    wing = WING_BASE / np.maximum(paint_rgb := np.array(srgb('#d9d2bf'), np.float32), 1e-3) * c[None, None] * .85
    trim = mat(f'Trim{i}', tuple(c), rough=.4, metal=.1, emit=.6, emit_color=tuple(c))
    return trim, mat(f'Wing{i}', (1, 1, 1), image(f'fighter_wing_{i}', np.clip(wing, 0, 1)), rough=.6, metal=.4)
MATS = [HULL, TRIM, DARK, GLASS, GLOW, HULL]


def box_uv(bm, size=4.0):
    """Box projection: each face takes the two axes across its normal, one image per `size` metres."""
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax = max(range(3), key=lambda k: abs(n[k]))
        a, b = [(1, 2), (0, 2), (0, 1)][ax]
        for l in f.loops:
            l[uv].uv = (l.vert.co[a] / size, l.vert.co[b] / size)


def obj(name, bm, mats=MATS):
    bm.normal_update()
    box_uv(bm)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    for m in mats:
        me.materials.append(m)
    return o


def loft(bm, sections, sides=16, mi=0, cap=True):
    """sections: [(y, cx, cz, rx, rz)], an elliptical tube along Y."""
    rings = []
    for y, cx, cz, rx, rz in sections:
        rings.append([bm.verts.new((cx + math.cos(2 * math.pi * k / sides) * rx, y, cz + math.sin(2 * math.pi * k / sides) * rz)) for k in range(sides)])
    for a, b in zip(rings, rings[1:]):
        for k in range(sides):
            j = (k + 1) % sides
            f = bm.faces.new((a[k], a[j], b[j], b[k]))
            f.material_index = mi
            f.smooth = True
    if cap:
        for r in (rings[0], rings[-1]):
            if len({tuple(round(c, 5) for c in v.co) for v in r}) > 2:
                f = bm.faces.new(r)
                f.material_index = mi
    return rings


def slab(bm, pts, thick, mi, z=0.0):
    """A flat plate from a polygon in the XY plane at height z."""
    top = [bm.verts.new((x, y, z + thick / 2)) for x, y in pts]
    bot = [bm.verts.new((x, y, z - thick / 2)) for x, y in pts]
    bm.faces.new(top).material_index = mi
    bm.faces.new(list(reversed(bot))).material_index = mi
    n = len(pts)
    for k in range(n):
        j = (k + 1) % n
        bm.faces.new((top[k], bot[k], bot[j], top[j])).material_index = mi


def box(bm, x0, x1, y0, y1, z0, z1, mi):
    v = [bm.verts.new(c) for c in ((x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
                                    (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1))]
    for f in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
        bm.faces.new([v[i] for i in f]).material_index = mi


def flat(rings):
    for r in rings:
        for v in r:
            for f in v.link_faces:
                f.smooth = False


bm = bmesh.new()
# the hull: an armoured, faceted (octagonal) body, a blunt wedge at the front, the engine block widening at the back
flat(loft(bm, [(-3.9, 0, -.05, .42, .3), (-3.5, 0, 0, .7, .5), (-2.2, 0, .05, .82, .62), (.8, 0, .05, .86, .66),
               (2.4, 0, 0, .95, .62), (3.5, 0, 0, .9, .55), (3.7, 0, 0, .75, .45)], sides=8, mi=0))
# a sensor block on the nose, a dark band of armour round the middle, green trim along the spine
box(bm, -.32, .32, -4.3, -3.85, -.25, .15, 2)
box(bm, -.12, .12, -4.42, -4.28, -.12, .04, 4)  # the sensor's eye
box(bm, -.88, .88, -.6, -.2, -.66, .72, 2)
box(bm, -.1, .1, -2.0, 3.2, .68, .78, 1)
# the cockpit: a faceted, angular canopy (pilot in front, copilot behind), set into the hull's top
flat(loft(bm, [(-2.9, 0, .45, .12, .06), (-2.5, 0, .62, .48, .22), (-1.3, 0, .72, .52, .26), (-.3, 0, .7, .46, .22),
               (.3, 0, .6, .2, .1)], sides=6, mi=3))
# engine nacelles on short pylons: ribbed armour rings, big glowing thrust rings at the back
for s in (1, -1):
    X = s * 1.75
    box(bm, min(s * .7, s * 1.5), max(s * .7, s * 1.5), .4, 2.6, -.2, .12, 2)  # pylon
    flat(loft(bm, [(-.6, X, 0, .2, .2), (-.3, X, 0, .46, .46), (3.6, X, 0, .5, .5), (3.95, X, 0, .58, .58),
                   (4.1, X, 0, .52, .52)], sides=10, mi=0))
    for y in (.4, 1.3, 2.2, 3.1):  # ribs
        flat(loft(bm, [(y, X, 0, .54, .54), (y + .18, X, 0, .54, .54)], sides=10, mi=2))
    loft(bm, [(4.05, X, 0, .44, .44), (4.12, X, 0, .4, .4)], sides=16, mi=4)  # the thrust glow
    loft(bm, [(-.62, X, 0, .14, .14), (-.58, X, 0, .16, .16)], sides=10, mi=4)  # intake light
    # a radiator fin standing up off each nacelle, its edge lit green
    box(bm, X - .05, X + .05, .2, 3.0, .45, 1.45, 2)
    box(bm, X - .07, X + .07, .15, 3.05, 1.42, 1.52, 1)
    # manoeuvring thrusters: blocks at the front and back of each nacelle
    for y in (-.4, 3.5):
        box(bm, X + s * .45, X + s * .75, y - .15, y + .15, -.15, .15, 2)
        box(bm, X + s * .74, X + s * .78, y - .08, y + .08, -.08, .08, 4)
    # pipes along the hull's flanks
    for z in (-.15, .15):
        loft(bm, [(-1.8, s * .9, z, .05, .05), (2.2, s * .98, z, .05, .05)], sides=6, mi=2)
# X-wings: two per side off each nacelle, one up and one down (playtest: "some x-wings and thrusters"), each with a
# thruster pod and a cannon at its tip
def wing(s, up):
    t = bmesh.new()
    slab(t, [(0, .5), (2.7, 1.3), (2.7, 2.7), (0, 3.0)], .09, 5)  # root on the nacelle, tapering out (its own paint)
    a = math.radians(22 if up else -22)
    for v in t.verts:
        x, y, z = v.co
        v.co = V((s * (1.75 + math.cos(a) * x) - s * math.sin(a) * 0 , y, math.sin(a) * x + z * math.cos(a)))
    tm = bpy.data.meshes.new('wing')
    t.to_mesh(tm)
    t.free()
    bm.from_mesh(tm)
    tx, tz = s * (1.75 + math.cos(a) * 2.75), math.sin(a) * 2.75
    loft(bm, [(.9, tx, tz, .05, .05), (1.1, tx, tz, .17, .17), (2.9, tx, tz, .17, .17), (3.0, tx, tz, .15, .15)], sides=8, mi=2)
    loft(bm, [(2.98, tx, tz, .12, .12), (3.06, tx, tz, .1, .1)], sides=8, mi=4)  # its thruster's glow
    loft(bm, [(-1.6, tx, tz, .04, .04), (1.0, tx, tz, .05, .05)], sides=6, mi=2)  # the cannon
    box(bm, tx - .02, tx + .02, .6, 2.9, tz - .02 + (.1 if up else -.14), tz + (.14 if up else -.1), 1)  # a green stripe
    return tx, tz
TIPS = [wing(s, up) for s in (1, -1) for up in (True, False)]
# the main thruster at the back of the hull
loft(bm, [(3.68, 0, 0, .55, .34), (3.76, 0, 0, .5, .3)], sides=8, mi=4)
# a fuel tank slung under the keel, and an antenna mast
loft(bm, [(-1.6, 0, -.72, .1, .1), (-1.3, 0, -.72, .3, .3), (1.8, 0, -.72, .3, .3), (2.1, 0, -.72, .1, .1)], sides=10, mi=1)
box(bm, -.04, .04, 1.6, 1.7, .7, 1.7, 2)
box(bm, -.06, .06, 1.6, 1.72, 1.66, 1.74, 4)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
o_hull = obj('fighter', bm)

# the copilot's turret: a squat dome with twin barrels, pivot at its base
bm = bmesh.new()
loft(bm, [(-.35, 0, 0, .02, .02), (-.3, 0, 0, .28, .28), (.3, 0, 0, .28, .28), (.35, 0, 0, .02, .02)], sides=12, mi=2)
for v in bm.verts:
    v.co.z = max(0, v.co.z) * .9 + .02
for s in (1, -1):
    loft(bm, [(-1.3, s * .1, .12, .04, .04), (.0, s * .1, .12, .05, .05)], sides=8, mi=0)
    loft(bm, [(-1.36, s * .1, .12, .03, .03), (-1.3, s * .1, .12, .035, .035)], sides=8, mi=4)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
o_turret = obj('fighter_turret', bm)

# ---- checks: about 8 m long, nose toward -Y, about 5 m across (nacelles and thrusters, no wings)
xs = [v.co.x for v in o_hull.data.vertices]
ys = [v.co.y for v in o_hull.data.vertices]
zs = [v.co.z for v in o_hull.data.vertices]
print('CHECK fighter length', round(max(ys) - min(ys), 2), 'span', round(max(xs) - min(xs), 2), 'height', round(max(zs) - min(zs), 2), 'nose y', round(min(ys), 2))
assert 7.5 < max(ys) - min(ys) < 9 and min(ys) < -4 and 8 < max(xs) - min(xs) < 10
print('CHECK tris', sum(len(p.vertices) - 2 for p in o_hull.data.polygons))
print('CHECK wingtips', [(round(x, 2), round(z, 2)) for x, z in TIPS])
TURRET_AT = (0, 1.2, .7)  # where the turret sits on the hull's top (Blender), behind the canopy; rig.ts TURRET_AT

if PREVIEW:
    os.makedirs(DOCS, exist_ok=True)
    try:
        scene.render.engine = 'BLENDER_EEVEE'
    except TypeError:
        pass
    scene.eevee.use_bloom = True
    scene.render.resolution_x, scene.render.resolution_y = 800, 520
    world = bpy.data.worlds.new('w')
    scene.world = world
    world.use_nodes = True
    next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND').inputs['Color'].default_value = (0.02, 0.02, 0.04, 1)
    o_turret.location = TURRET_AT
    for loc, e in (((4, -6, 5), 1500), ((-5, 4, 3), 600)):
        ld = bpy.data.lights.new('l', 'AREA')
        ld.energy, ld.size = e, 4
        lo = bpy.data.objects.new('l', ld)
        lo.location = loc
        lo.rotation_euler = (V((0, 0, 0)) - V(loc)).to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(lo)
    cd = bpy.data.cameras.new('c')
    cd.lens = 35
    cam = bpy.data.objects.new('c', cd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    for tag, loc in (('front', (6, -9, 4)), ('chase', (0, 11, 3.5)), ('top', (0.01, 0, 14))):
        cam.location = loc
        cam.rotation_euler = (V((0, 0, 0)) - V(loc)).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(DOCS, f'fighter_{tag}.png')
        bpy.ops.render.render(write_still=True)
    o_turret.location = (0, 0, 0)

for i in range(len(TINTS)):
    trim, wing = paint(i)
    o_hull.data.materials[1] = trim
    o_hull.data.materials[5] = wing
    export(f'fighter_{i}.glb', [o_hull])
print('CHECK variants', len(TINTS))
export('fighter_turret.glb', [o_turret])
