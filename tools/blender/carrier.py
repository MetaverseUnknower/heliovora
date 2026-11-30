# The carrier: a giant starship of which the hangar (hangar.py) is one section (playtest: "improve the carrier so it
# looks like the hangar is just one section of a giant starship"). Authored like hangar.py, in scene coordinates
# (Blender X = scene x, Blender Y = scene z, Z up) and placed at the origin turned 180°. It lies east–west along the
# scene's south edge (it can't go further south: that's the edge), the hangar's bay in its north flank facing the
# star: a tapered bow east, four great engines at the stern west, decks stepping up to a command tower behind the
# hangar, rows of lit windows, armour seams, a green deck stripe, antennas. Keep in step with formation.ts CARRIER.
# Run: npm run models -- carrier.py   (PREVIEW=1 also renders docs/previews/carrier_*.png)
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh, bpy
from mathutils import Vector as V
from mathutils import Matrix
from waitlib import clear, export, mat, srgb, text_polys

DOCS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'docs', 'previews')
PREVIEW = os.environ.get('PREVIEW') == '1'
clear()
scene = bpy.context.scene
MID = 512
# the hangar section (hangar.py's outside): x 472..552, z 2..52, up to y 18
HX0, HX1, HTOP = MID - 40, MID + 40, 18
# the ship (formation.ts CARRIER): hull x 292..732, z 2..54, decks to 34, upper deck to 46, tower to 70
SX0, SX1, Z0, Z1, DECK1, DECK2 = MID - 220, MID + 220, 2, 54, 34, 46
TX0, TX1, TZ0, TZ1, TTOP = MID - 60, MID - 14, 8, 32, 70

# lit faintly from within, like the hangar's walls: in the explorer's dark sky a metallic hull has nothing to reflect
# and showed as a black silhouette (playtest frames of the win's carrier shot); the plates a shade darker than the hull
HULL = mat('CarrierHull', srgb('#8f8a7e'), rough=.55, metal=.15, emit=.16, emit_color=srgb('#8f8a7e'))
PLATE = mat('CarrierPlate', srgb('#6c6a63'), rough=.6, metal=.2, emit=.11, emit_color=srgb('#6c6a63'))
DARK = mat('CarrierDark', srgb('#2b2e33'), rough=.5, metal=.7)
GREEN = mat('CarrierGreen', srgb('#3fae5a'), rough=.4, emit=1.4, emit_color=srgb('#3fae5a'))
WINDOW = mat('CarrierWindow', srgb('#ffd9a0'), rough=.3, emit=4, emit_color=srgb('#ffd29a'))
ENGINE = mat('CarrierEngine', srgb('#7ff6ff'), rough=.3, emit=7, emit_color=srgb('#5ff0ff'))
parts = []


def add(name, bm, m):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    me.materials.append(m)
    parts.append(o)
    return o


def box(name, x0, x1, z0, z1, y0, y1, m):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = V(((x0 + x1) / 2 + v.co.x * (x1 - x0), (z0 + z1) / 2 + v.co.y * (z1 - z0), (y0 + y1) / 2 + v.co.z * (y1 - y0)))
    return add(name, bm, m)


def hull_of(name, pts, m):
    """A convex solid through scene-space points (x, z, y)."""
    bm = bmesh.new()
    vs = [bm.verts.new((x, z, y)) for x, z, y in pts]
    bmesh.ops.convex_hull(bm, input=vs)
    return add(name, bm, m)


def cyl_x(name, x0, x1, z, y, r, m, seg=20):
    """A cylinder along scene x."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=x1 - x0)
    for v in bm.verts:
        cx, cy, cz = v.co
        v.co = V(((x0 + x1) / 2 + cz, z + cx, y + cy))
    return add(name, bm, m)


# ---- the body: blocks either side of the hangar section, decks over it, flush with its bay face (z 52)
# west of the hangar, round the Species Showcase's hall (museum.py's mirror image: x 425.4-472)
WX0 = 2 * MID - 598.6
box('bodyW', SX0, HX0, Z0, Z1 - 2, 9.6, DECK1, HULL)
box('bodyW', SX0, WX0, Z0, Z1 - 2, 0, 9.6, HULL)
box('bodyW', WX0, HX0, Z0, 5.4, 0, 9.6, HULL)
box('bodyW', WX0, HX0, 46.6, Z1 - 2, 0, 9.6, HULL)
# east of the hangar, around the museum's hall (museum.py: x 552-598.6, z 5.4-46.6, up to 9.6): whole, its west face
# stood at the end of the hangar's doorway passage and walled the museum off from view
MX1, MZ0, MZ1, MTOP = 598.6, 5.4, 46.6, 9.6
box('bodyE', HX1, SX1, Z0, Z1 - 2, MTOP, DECK1, HULL)
box('bodyE', MX1, SX1, Z0, Z1 - 2, 0, MTOP, HULL)
box('bodyE', HX1, MX1, Z0, MZ0, 0, MTOP, HULL)
box('bodyE', HX1, MX1, MZ1, Z1 - 2, 0, MTOP, HULL)
box('bodyOverHangar', HX0, HX1, Z0, Z1 - 2, HTOP, DECK1, HULL)
# a keel line along the bottom, either side of the hangar (across it, it lay over the deck's floor: playtest "we
# have lost the floor of the hangar")
box('belly', SX0 + 10, 2 * MID - 600, Z0 + 4, Z1 - 6, -0.01, 0.6, DARK)  # (short of the Species Showcase)
box('belly', 600, SX1 - 10, Z0 + 4, Z1 - 6, -0.01, 0.6, DARK)  # (past the museum, museum.py x 552-598: it stood over its floor)
# the upper deck, stepped back, and the command tower behind the hangar
box('deck2', SX0 + 40, SX1 - 40, Z0 + 4, Z1 - 12, DECK1, DECK2, PLATE)
box('tower', TX0, TX1, TZ0, TZ1, DECK2, TTOP, HULL)
box('towerCap', TX0 - 3, TX1 + 3, TZ0 - 3, TZ1 + 3, TTOP, TTOP + 2, DARK)
# the bow: a wedge narrowing east
hull_of('bow', [
    (SX1, Z0, 0), (SX1, Z1 - 2, 0), (SX1, Z0, DECK1), (SX1, Z1 - 2, DECK1),
    (SX1 + 110, 26, 12), (SX1 + 110, 30, 12), (SX1 + 110, 26, 20), (SX1 + 110, 30, 20)
], HULL)
hull_of('prow', [(SX1 + 100, 25, 14), (SX1 + 100, 31, 14), (SX1 + 100, 28, 22), (SX1 + 135, 28, 16)], DARK)
# sloped armour skirts along the top and bottom edges of the north face: not a box
hull_of('skirtTop', [(SX0, Z1 - 2, DECK1 - 8), (SX1, Z1 - 2, DECK1 - 8), (SX0, Z1 + 3, DECK1 - 5), (SX1, Z1 + 3, DECK1 - 5),
                     (SX0, Z1 - 2, DECK1), (SX1, Z1 - 2, DECK1)], PLATE)
# (either side of the hangar: across it, it stood in the bay's mouth: playtest "a black bottom section to the ship
# that seems to block the entry to the hangar")
for xa, xb in ((SX0, HX0), (HX1, SX1)):
    hull_of('skirtLow', [(xa, Z1 - 2, 0), (xb, Z1 - 2, 0), (xa, Z1 + 2, 4), (xb, Z1 + 2, 4), (xa, Z1 - 2, 6), (xb, Z1 - 2, 6)], DARK)
# the stern: an engine block and four great engines firing west
box('sternBlock', SX0 - 30, SX0, Z0 + 2, Z1 - 4, 2, DECK1 - 2, PLATE)
for z in (16, 40):
    for y in (10, 25):
        cyl_x('engine', SX0 - 70, SX0 - 20, z, y, 9.5, DARK)
        cyl_x('engineRing', SX0 - 76, SX0 - 70, z, y, 10.6, PLATE)
        cyl_x('engineGlow', SX0 - 77, SX0 - 76.5, z, y, 9.0, ENGINE)
# armour: plates proud of the hull along the north face, seams between them
for x in range(SX0 + 6, SX1 - 10, 22):
    if HX0 - 4 < x < HX1 + 4:
        continue
    box('plate', x, x + 18, Z1 - 2, Z1 - 1.4, 3, DECK1 - 3, PLATE)
    box('seam', x + 19, x + 20, Z1 - 2, Z1 - 1.5, 1, DECK1 - 1, DARK)
# lit windows: rows down the north face (not across the hangar section's front), the upper deck and the tower
import random
rnd = random.Random(7)
NAME_X = MID + 150  # the ship's name, centred here on the flank (below)
for y in (8, 24.4):  # the upper row under the top skirt (at 26 its slope swallowed two-thirds of each window)
    x = SX0 + 8
    while x < SX1 - 10:
        run = rnd.randint(2, 7)  # a lit stretch of windows, then a dark gap
        for k in range(run):
            if not (HX0 - 6 < x < HX1 + 6) and not (NAME_X - 50 < x < NAME_X + 50):
                box('window', x, x + 2.4, Z1 - 1.36, Z1 - 1.3, y, y + 1.1, WINDOW)
            x += 4.2
        x += rnd.randint(10, 34)
x = SX0 + 46
while x < SX1 - 50:
    for k in range(rnd.randint(3, 8)):
        # proud of the upper deck's face (z Z1 - 12), as the tower's are: built inside it, their faces shared its plane and
        # flickered against it
        box('window', x, x + 2.2, Z1 - 12.0, Z1 - 11.75, DECK1 + 5, DECK1 + 6, WINDOW)
        x += 3.6
    x += rnd.randint(14, 40)
for side in range(4):
    for k in range(6):
        u = (k + 0.5) / 6
        if side == 0:
            box('towerWin', TX0 + u * (TX1 - TX0) - 1.5, TX0 + u * (TX1 - TX0) + 1.5, TZ1, TZ1 + 0.06, TTOP - 8, TTOP - 4, WINDOW)
        elif side == 1:
            box('towerWin', TX0 + u * (TX1 - TX0) - 1.5, TX0 + u * (TX1 - TX0) + 1.5, TZ0 - 0.06, TZ0, TTOP - 8, TTOP - 4, WINDOW)
        elif side == 2:
            box('towerWin', TX0 - 0.06, TX0, TZ0 + u * (TZ1 - TZ0) - 1.5, TZ0 + u * (TZ1 - TZ0) + 1.5, TTOP - 8, TTOP - 4, WINDOW)
        else:
            box('towerWin', TX1, TX1 + 0.06, TZ0 + u * (TZ1 - TZ0) - 1.5, TZ0 + u * (TZ1 - TZ0) + 1.5, TTOP - 8, TTOP - 4, WINDOW)
# a green stripe along the deck edge, the length of the ship
box('stripe', SX0, SX1, Z1 - 2.2, Z1 - 1.2, DECK1 - 1.2, DECK1 - 0.4, GREEN)
box('stripe2', SX0 + 40, SX1 - 40, Z1 - 12.2, Z1 - 11.2, DECK2 - 1.2, DECK2 - 0.4, GREEN)
# its name, big along the flank east of the hangar, read from out in the arena (viewers face south: +x is their left)
M = Matrix(((-1, 0, 0, NAME_X), (0, 0, 1, Z1 - 1.25), (0, 1, 0, 15.8), (0, 0, 0, 1)))
bm = bmesh.new()
for poly in text_polys('SEEDBEARER', 6.5, M):
    bm.faces.new([bm.verts.new(p) for p in poly])
add('name', bm, GREEN)
# antennas and a dish on the tower
for x, h in ((TX0 + 8, 16), (TX0 + 20, 10), (TX1 - 6, 13)):
    box('mast', x - 0.3, x + 0.3, TZ0 + 10, TZ0 + 10.6, TTOP + 2, TTOP + 2 + h, DARK)
for x in range(SX0 + 60, SX1 - 60, 70):
    box('vent', x, x + 14, Z0 + 10, Z0 + 22, DECK2, DECK2 + 2.5, DARK)

# ---- checks: in the scene, under the height limit, clear of the hangar's bay
xs = [v.co.x for o in parts for v in o.data.vertices]
zs = [v.co.y for o in parts for v in o.data.vertices]
ys = [v.co.z for o in parts for v in o.data.vertices]
print('CHECK carrier x', round(min(xs)), round(max(xs)), 'z', round(min(zs)), round(max(zs)), 'y', round(min(ys), 2), round(max(ys)))
assert min(xs) > 0 and max(xs) < 1024 and min(zs) >= 0 and max(ys) < 230

if PREVIEW:
    os.makedirs(DOCS, exist_ok=True)
    try:
        scene.render.engine = 'BLENDER_EEVEE'
    except TypeError:
        pass
    scene.eevee.use_bloom = True
    scene.render.resolution_x, scene.render.resolution_y = 1200, 520
    world = bpy.data.worlds.new('w')
    scene.world = world
    world.use_nodes = True
    next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND').inputs['Color'].default_value = (0.004, 0.004, 0.008, 1)
    # with the hangar section in place
    bpy.ops.import_scene.gltf(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'models', 'hangar.glb'))
    for o in bpy.context.selected_objects:
        if o.parent is None:
            o.rotation_euler = (0, 0, 0)
    ld = bpy.data.lights.new('sun', 'SUN'); ld.energy = 0.6
    lo = bpy.data.objects.new('sun', ld); lo.rotation_euler = (math.radians(50), 0, math.radians(30)); scene.collection.objects.link(lo)
    cd = bpy.data.cameras.new('c'); cd.lens = 24
    cam = bpy.data.objects.new('c', cd); scene.collection.objects.link(cam); scene.camera = cam
    for tag, loc, at in (('from_arena', (MID - 160, 420, 110), (MID, 20, 20)), ('front', (MID, 360, 40), (MID, 20, 25))):
        cam.location = loc
        cam.rotation_euler = (V(at) - V(loc)).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(DOCS, f'carrier_{tag}.png')
        bpy.ops.render.render(write_still=True)

export('carrier.glb', parts)
