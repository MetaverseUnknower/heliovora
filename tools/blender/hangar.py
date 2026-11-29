# The carrier's hangar deck, authored in scene coordinates (Blender X = scene x, Blender Y = scene z, Z up) and placed
# at the origin turned 180° (that cancels the explorer's mirrored glTF import). Matches src/shared/formation.ts:
# inside x 222..290, z 4..48, floor 0, ceiling 14; the bay (x 226..286, up to 12 m) opens north toward the star.
# A faint force field fills the bay (with a collider) so nobody walks out into the dark.
# Run: npm run models -- hangar.py   (PREVIEW=1 also renders docs/previews/hangar_*.png)
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh, bpy
from mathutils import Vector as V
from waitlib import clear, export, mat, srgb

DOCS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'docs', 'previews')
PREVIEW = os.environ.get('PREVIEW') == '1'
clear()
scene = bpy.context.scene
MID = 512  # the scene's middle (64 × 16 / 2); keep in step with PARCELS_SIDE
X0, X1, Z0, Z1, TOP = MID - 34, MID + 34, 4, 48, 14
BX0, BX1, BTOP = MID - 30, MID + 30, 12

DECK = mat('Deck', srgb('#3a4048'), rough=.55, metal=.6, emit=.08, emit_color=srgb('#3a4048'))
WALL = mat('Wall', srgb('#d9d2c0'), rough=.5, metal=.2, emit=.12, emit_color=srgb('#d9d2c0'))
HULL = mat('Hull', srgb('#b9b3a4'), rough=.45, metal=.35, emit=.05, emit_color=srgb('#b9b3a4'))
GREEN = mat('Green', srgb('#3fae5a'), rough=.4, emit=1.2, emit_color=srgb('#3fae5a'))
LAMP = mat('Lamp', srgb('#fff2d8'), rough=.3, emit=6, emit_color=srgb('#fff2d8'))
# barely there (its glow isn't dimmed by its transparency, and at .25 it painted space teal); matte, no sheen: a glossy pane mirrored the explorer's stock sky (moon and clouds) across the bay
FIELD = mat('Field', srgb('#5ff0ff'), rough=1.0, emit=.05, emit_color=srgb('#5ff0ff'), blend=True, alpha=.08)
next(n for n in FIELD.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Specular'].default_value = 0.0
WINDOW = mat('Window', srgb('#ffd9a0'), rough=.3, emit=4, emit_color=srgb('#ffd29a'))
LANE = mat('Lane', srgb('#5ff0ff'), rough=.3, emit=3, emit_color=srgb('#5ff0ff'))
parts, colliders = [], []


def box(name, x0, x1, z0, z1, y0, y1, m, collide=False, keep=True):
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
    if keep:
        parts.append(o)
    if collide:
        c = o.copy()
        c.data = o.data.copy()
        c.name = name + '_collider'
        scene.collection.objects.link(c)
        colliders.append(c)
    return o


# the deck, walls and ceiling (inside faces matter; boxes are 0.6 m thick)
box('deck', X0 - 6, X1 + 6, Z0 - 2, Z1 + 4, -0.6, 0, DECK, True)
box('back', X0 - 6, X1 + 6, Z0 - 0.6, Z0, 0, TOP + 2, WALL, True)
# the west wall, with the doorway to the Species Showcase (museum.py's mirror image) at the same z as the east one's
box('left', X0 - 0.6, X0, Z0, 14, 0, TOP, WALL, True)
box('left', X0 - 0.6, X0, 20, Z1, 0, TOP, WALL, True)
box('leftLintel', X0 - 0.6, X0, 14, 20, 5, TOP, WALL, True)
# the east wall, with the doorway to the museum (museum.py: the Xenobotany Archive, through the hull's thickness)
DZ0, DZ1, DTOP = 14, 20, 5
box('right', X1, X1 + 0.6, Z0, DZ0, 0, TOP, WALL, True)
box('right', X1, X1 + 0.6, DZ1, Z1, 0, TOP, WALL, True)
box('rightLintel', X1, X1 + 0.6, DZ0, DZ1, DTOP, TOP, WALL, True)
box('ceiling', X0 - 6, X1 + 6, Z0 - 2, Z1 + 4, TOP, TOP + 0.6, WALL)
# the bay's frame: pillars either side and a lintel above, green-lit
box('lintel', X0, X1, Z1 - 0.8, Z1, BTOP, TOP, HULL, True)
box('pillarL', X0, BX0, Z1 - 0.8, Z1, 0, TOP, HULL, True)
box('pillarR', BX1, X1, Z1 - 0.8, Z1, 0, TOP, HULL, True)
box('bayStripe', BX0, BX1, Z1 - 0.05, Z1 + 0.05, BTOP - 0.25, BTOP, GREEN)
for x in (BX0, BX1):
    box('bayEdge', x - 0.2, x + 0.2, Z1 - 0.05, Z1 + 0.05, 0, BTOP, GREEN)
# the force field across the bay: a faint glow and a collider
box('field', BX0, BX1, Z1 - 0.45, Z1 - 0.35, 0, BTOP, FIELD, True)
# the outside: the carrier's hull wrapping the deck, a raised bridge on top, green stripes down its flanks
box('hullL', X0 - 6, X0 - 0.6, Z0 - 2, 14, 0, TOP + 4, HULL)
box('hullL', X0 - 6, X0 - 0.6, 20, Z1 + 4, 0, TOP + 4, HULL)
box('hullL', X0 - 6, X0 - 0.6, 14, 20, 5, TOP + 4, HULL)
box('passage', X0 - 6, X0 - 0.6, 14, 14.3, 0, 4.9, WALL, True)
box('passage', X0 - 6, X0 - 0.6, 19.7, 20, 0, 4.9, WALL, True)
box('passageTop', X0 - 6, X0 - 0.6, 14, 20, 4.9, 5, WALL)
for x in (X0 - 0.03, X0 - 6.06):
    box('doorEdge', x, x + 0.06, 13.85, 14, 0, 5, GREEN)
    box('doorEdge', x, x + 0.06, 20, 20.15, 0, 5, GREEN)
    box('doorEdge', x, x + 0.06, 14, 20, 4.85, 5, GREEN)
box('hullR', X1 + 0.6, X1 + 6, Z0 - 2, DZ0, 0, TOP + 4, HULL)
box('hullR', X1 + 0.6, X1 + 6, DZ1, Z1 + 4, 0, TOP + 4, HULL)
box('hullR', X1 + 0.6, X1 + 6, DZ0, DZ1, DTOP, TOP + 4, HULL)
# the passage through the hull: its walls and ceiling, green-lit edges at both ends
# (set in from the hull's faces at DZ0 / DZ1: sharing their plane, the two flickered through each other in the doorway)
box('passage', X1 + 0.6, X1 + 6, DZ0, DZ0 + 0.3, 0, DTOP - 0.1, WALL, True)
box('passage', X1 + 0.6, X1 + 6, DZ1 - 0.3, DZ1, 0, DTOP - 0.1, WALL, True)
box('passageTop', X1 + 0.6, X1 + 6, DZ0, DZ1, DTOP - 0.1, DTOP, WALL)
for x in (X1 - 0.03, X1 + 6.0):
    box('doorEdge', x, x + 0.06, DZ0 - 0.15, DZ0, 0, DTOP, GREEN)
    box('doorEdge', x, x + 0.06, DZ1, DZ1 + 0.15, 0, DTOP, GREEN)
    box('doorEdge', x, x + 0.06, DZ0, DZ1, DTOP - 0.15, DTOP, GREEN)
box('hullTop', X0 - 6, X1 + 6, Z0 - 2, Z1 + 4, TOP + 0.6, TOP + 4, HULL)
box('bridge', MID - 10, MID + 10, Z0 + 2, Z0 + 16, TOP + 4, TOP + 10, HULL)
box('bridgeGlass', MID - 9, MID + 9, Z0 + 15.95, Z0 + 16.05, TOP + 6, TOP + 9, LANE)
for x in ():
    box('flank', x - 0.05, x + 0.05, Z0, Z1 + 3, TOP - 1, TOP, GREEN)
# lit from inside: rows of warm windows down both flanks, across the front above the bay and round the bridge, and
# glowing edges on the front face, so from out in the dark the carrier reads as a ship (and as home)
for x, d in ():  # (the flanks' windows would show inside the museums, and the carrier hides them)
    for y in (4.5, 8.5, 12.5):
        for z in range(int(Z0) + 1, int(Z1) + 2, 4):
            box('window', x - 0.03, x + 0.03, z, z + 2.2, y, y + 0.8, WINDOW)
for y in (TOP + 1.4, TOP + 2.8):
    for x in range(int(X0) - 4, int(X1) + 4, 5):
        box('window', x, x + 2.6, Z1 + 4.03, Z1 + 4.09, y, y + 0.7, WINDOW)
for x in range(MID - 8, MID + 8, 3):
    box('window', x, x + 1.8, Z0 + 1.94, Z0 + 2.0, TOP + 6.5, TOP + 8.5, WINDOW)  # the bridge's back
for z in range(int(Z0) + 4, int(Z0) + 14, 3):
    for x in (MID - 10.06, MID + 10.06):
        box('window', x - 0.03, x + 0.03, z, z + 1.8, TOP + 6.5, TOP + 8.5, WINDOW)  # the bridge's sides
box('frontEdgeTop', X0 - 6, X1 + 6, Z1 + 4, Z1 + 4.12, TOP + 3.8, TOP + 4.1, GREEN)
for x in (X0 - 6, X1 + 5.7):
    box('frontEdgeSide', x, x + 0.3, Z1 + 4, Z1 + 4.12, 0, TOP + 4.1, GREEN)
# ceiling lamps in rows, and a glowing launch lane per bay spot
for i in range(5):  # five fighters, 12.5 m apart (formation.ts HANGAR_SPOTS)
    x = MID - 25 + i * 12.5
    box('lamp', x - 4, x + 4, 20, 36, TOP - 0.1, TOP, LAMP)
    box('lane', x - 0.15, x + 0.15, 22, Z1 - 1, 0.01, 0.03, LANE)
    for k in range(3):
        box('chevron', x - 2.5, x + 2.5, 40 + k * 2, 40.3 + k * 2, 0.01, 0.03, LANE)

# ---- checks: the inside is clear between the walls and the bay is as wide as formation.ts says
print('CHECK inside', X0, X1, Z0, Z1, 'bay', BX0, BX1, BTOP)
assert X1 - X0 == 68 and BX1 - BX0 == 60

if PREVIEW:
    os.makedirs(DOCS, exist_ok=True)
    try:
        scene.render.engine = 'BLENDER_EEVEE'
    except TypeError:
        pass
    scene.eevee.use_bloom = True
    scene.render.resolution_x, scene.render.resolution_y = 900, 520
    world = bpy.data.worlds.new('w')
    scene.world = world
    world.use_nodes = True
    next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND').inputs['Color'].default_value = (0.0, 0.0, 0.0, 1)
    for c in colliders:
        c.hide_render = True
    for i in range(3):
        ld = bpy.data.lights.new('l', 'POINT')
        ld.energy = 60000
        lo = bpy.data.objects.new('l', ld)
        lo.location = (MID - 20 + i * 20, 28, 12)
        scene.collection.objects.link(lo)
    cd = bpy.data.cameras.new('c')
    cd.lens = 22
    cam = bpy.data.objects.new('c', cd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    for tag, loc, at in (('inside', (MID, 8, 1.7), (MID, 48, 4)), ('outside', (MID + 60, 120, 40), (MID, 30, 8)), ('from_arena', (MID - 70, 160, 45), (MID, 30, 9))):
        cam.location = loc
        cam.rotation_euler = (V(at) - V(loc)).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(DOCS, f'hangar_{tag}.png')
        bpy.ops.render.render(write_still=True)

# the ceiling lamps on their own (hangar_lamps.glb): they go out for the countdown's last 10 s (playtest: "the overhead
# lights of the carrier go out"), so they can't be baked into the hangar
lamps = [o for o in parts if o.name.startswith('lamp')]
parts = [o for o in parts if not o.name.startswith('lamp')]
export('hangar.glb', parts + colliders)
for o in bpy.context.scene.objects:
    o.select_set(False)
export('hangar_lamps.glb', lamps)

# the countdown's last 10 s (hangar_accents.glb, shown then): "a bunch of cyberpunk-looking uplighting and accent lighting
# makes the interior of the carrier look much more dark and futuristic". Magenta neon along the foot of every wall,
# cyan uplight bars up the walls (not across the museum doorways, z 14-20), a cyan glow under each fighter.
NEON = mat('Neon', srgb('#ff2bd6'), rough=.3, emit=7, emit_color=srgb('#ff2bd6'))
UP = mat('Uplight', srgb('#2bf0ff'), rough=.3, emit=6, emit_color=srgb('#2bf0ff'))
UNDER = mat('Underglow', srgb('#7a3cff'), rough=.3, emit=4, emit_color=srgb('#7a3cff'))
parts.clear()
box('neonBack', X0, X1, Z0 + 0.02, Z0 + 0.12, 0.05, 0.16, NEON)
for x0, x1 in ((X0 + 0.02, X0 + 0.12), (X1 - 0.12, X1 - 0.02)):
    box('neonSide', x0, x1, Z0, 14, 0.05, 0.16, NEON)
    box('neonSide', x0, x1, 20, Z1 - 1, 0.05, 0.16, NEON)
for x in range(int(X0) + 6, int(X1) - 4, 8):  # up the back wall
    box('upBack', x - 0.12, x + 0.12, Z0 + 0.03, Z0 + 0.1, 0.2, 5.5, UP)
for z in (7, 11, 24, 30, 36, 42):  # up the side walls, clear of the doorways
    for x0, x1 in ((X0 + 0.03, X0 + 0.1), (X1 - 0.1, X1 - 0.03)):
        box('upSide', x0, x1, z - 0.12, z + 0.12, 0.2, 5.5, UP)
for i in range(5):  # under each fighter (formation.ts HANGAR_SPOTS: z 28)
    x = MID - 25 + i * 12.5
    # two thin strips either side of the ship, not a slab (playtest: a solid violet slab under each ship read wrong)
    for z in (27.1, 28.9):
        box('under', x - 3.6, x + 3.6, z - 0.06, z + 0.06, 0.012, 0.03, UNDER)
accents = list(parts)
print('CHECK accents', len(accents))
for o in bpy.context.scene.objects:
    o.select_set(False)
export('hangar_accents.glb', accents)
