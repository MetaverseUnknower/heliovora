# The squadron's two-seat fighter, nose toward Blender -Y (scene +z), about 8 m long, origin at its centre of mass.
#   fighter.glb         hull, swept wings, twin tails, tandem canopy (pilot in front, copilot behind), engines
#   fighter_turret.glb  the copilot's twin-barrel turret, pivot at its base, barrels along -Y (scene +z)
# Galaxy Gardeners colours: a cream hull with leaf-green trim; engines and canopy glow cyan.
# Run: npm run models -- fighter.py   (PREVIEW=1 also renders docs/previews/fighter_*.png)
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh, bpy
from mathutils import Vector as V
from waitlib import clear, export, mat, srgb

DOCS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'docs', 'previews')
PREVIEW = os.environ.get('PREVIEW') == '1'
clear()
scene = bpy.context.scene
HULL = mat('Hull', srgb('#ece6d6'), rough=.35, metal=.2, emit=.15, emit_color=srgb('#ece6d6'))
TRIM = mat('Trim', srgb('#3fae5a'), rough=.4, metal=.1, emit=.4, emit_color=srgb('#3fae5a'))
DARK = mat('Dark', srgb('#2a2f36'), rough=.5, metal=.5)
GLASS = mat('Glass', srgb('#0d3440'), rough=.05, metal=.3, emit=1.2, emit_color=srgb('#2fd8e8'))
GLOW = mat('Engine', srgb('#7ff6ff'), rough=.3, emit=8, emit_color=srgb('#5ff0ff'))
MATS = [HULL, TRIM, DARK, GLASS, GLOW]


def obj(name, bm, mats=MATS):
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


bm = bmesh.new()
# fuselage: a needle nose swelling to the cockpit, then the engine block
loft(bm, [(-4.3, 0, -.05, .02, .02), (-3.6, 0, -.02, .28, .22), (-2.6, 0, .02, .5, .4), (-1.2, 0, .05, .62, .5),
          (.4, 0, .05, .7, .52), (2.2, 0, .02, .72, .48), (3.4, 0, 0, .66, .42), (3.7, 0, 0, .6, .38)], mi=0)
# canopy: one long bubble over two seats, pilot in front
loft(bm, [(-2.5, 0, .3, .05, .05), (-2.1, 0, .42, .3, .25), (-1.2, 0, .5, .38, .33), (-.2, 0, .5, .38, .32),
          (.6, 0, .42, .3, .22), (1.0, 0, .32, .08, .06)], sides=14, mi=3)
# wings: swept back, a green leading edge
for s in (1, -1):
    slab(bm, [(s * .55, -1.0), (s * 4.0, 2.2), (s * 4.0, 2.9), (s * .6, 2.6)], .12, 0, z=-.05)
    slab(bm, [(s * .55, -1.05), (s * 4.02, 2.15), (s * 4.06, 2.35), (s * .6, -.75)], .14, 1, z=-.05)
    # a canard by the nose
    slab(bm, [(s * .35, -2.9), (s * 1.3, -2.3), (s * 1.3, -2.05), (s * .4, -2.2)], .08, 1, z=0)
# twin tails, canted outward
for s in (1, -1):
    t = bmesh.new()
    slab(t, [(0, 1.9), (1.5, 3.4), (1.5, 3.9), (0, 3.6)], .1, 0)
    for v in t.verts:
        x, y, z = v.co
        a = math.radians(70 if s > 0 else 110)  # rotate the plate up out of XY, canted 20° outward
        v.co = V((s * .45 + math.cos(a) * x * s if s > 0 else -.45 + math.cos(a) * x, y, .3 + math.sin(a) * x))
    tm = bpy.data.meshes.new('tail')
    t.to_mesh(tm)
    t.free()
    bm.from_mesh(tm)
# engines: two pods with glowing nozzles
for s in (1, -1):
    loft(bm, [(1.6, s * .62, -.12, .05, .05), (2.0, s * .62, -.12, .28, .28), (3.8, s * .62, -.12, .3, .3), (3.95, s * .62, -.12, .26, .26)], sides=12, mi=2)
    loft(bm, [(3.93, s * .62, -.12, .22, .22), (4.0, s * .62, -.12, .2, .2)], sides=12, mi=4)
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

# ---- checks: about 8 m long, nose toward -Y, wingspan about 8 m
xs = [v.co.x for v in o_hull.data.vertices]
ys = [v.co.y for v in o_hull.data.vertices]
zs = [v.co.z for v in o_hull.data.vertices]
print('CHECK fighter length', round(max(ys) - min(ys), 2), 'span', round(max(xs) - min(xs), 2), 'height', round(max(zs) - min(zs), 2), 'nose y', round(min(ys), 2))
assert 7.5 < max(ys) - min(ys) < 9 and min(ys) < -4 and 7 < max(xs) - min(xs) < 9
print('CHECK tris', sum(len(p.vertices) - 2 for p in o_hull.data.polygons))
TURRET_AT = (0, 1.2, .45)  # where the turret sits on the hull (Blender), behind the canopy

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

export('fighter.glb', [o_hull])
export('fighter_turret.glb', [o_turret])
