# The briefing video's shots (playtest: "can we make the briefing video in english"), rendered from the game's own
# exported models so the briefing always looks like the game. One shot per run; tools/briefing.py cuts them together.
# The models import in the coordinates they were authored in (Blender X = scene x, Y = scene z, Z up); the star's
# models are centred on the origin, the carrier and hangar in scene coordinates.
# Run: Blender -b --factory-startup --python tools/blender/briefing.py -- SHOT FRAMES OUTDIR
import json, math, os, sys
import bpy
from mathutils import Vector as V, Quaternion as Q

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
SHOT, FRAMES, OUT = sys.argv[sys.argv.index('--') + 1:][:3]
FRAMES = int(FRAMES)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.fps = 24
sc.frame_start, sc.frame_end = 1, FRAMES
MID = 512


def load(name, loc=(0, 0, 0), scale=1.0, rot=(0, 0, 0)):
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'assets', 'models', name + '.glb'))
    objs = list(bpy.context.selected_objects)
    root = bpy.data.objects.new(name + '_root', None)
    sc.collection.objects.link(root)
    for o in objs:
        if o.parent is None:
            o.parent = root
        if 'collider' in o.name:
            o.hide_render = True
    root.location, root.scale, root.rotation_euler = loc, (scale,) * 3, rot
    return root


def key(obj, frame, **kw):
    for k, v in kw.items():
        setattr(obj, k, v)
        obj.keyframe_insert(data_path=k, frame=frame)


def light(loc, energy, colour, kind='POINT', size=10, at=(0, 0, 0)):
    ld = bpy.data.lights.new('l', kind)
    ld.energy = energy
    ld.color = colour
    if kind == 'AREA':
        ld.size = size
    if kind == 'SUN':
        ld.energy = energy
    lo = bpy.data.objects.new('l', ld)
    lo.location = loc
    sc.collection.objects.link(lo)
    lo.rotation_euler = (V(at) - V(loc)).to_track_quat('-Z', 'Y').to_euler()
    return lo


def camera(lens=32):
    cd = bpy.data.cameras.new('c')
    cd.lens = lens
    cd.clip_end = 5000
    cam = bpy.data.objects.new('c', cd)
    sc.collection.objects.link(cam)
    sc.camera = cam
    return cam


def aim(cam, frame, at, frm):
    cam.location = frm
    cam.rotation_euler = (V(at) - V(frm)).to_track_quat('-Z', 'Y').to_euler()
    cam.keyframe_insert('location', frame=frame)
    cam.keyframe_insert('rotation_euler', frame=frame)


def emit_mat(name, col, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Emission'].default_value = (*col, 1)
    b.inputs['Emission Strength'].default_value = strength
    return m


def beam(name, a, b, radius, mat):
    """A thin glowing cylinder from a to b (a laser)."""
    d = V(b) - V(a)
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=radius, depth=d.length, location=(V(a) + V(b)) / 2)
    o = bpy.context.active_object
    o.name = name
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = V((0, 0, 1)).rotation_difference(d.normalized())
    o.data.materials.append(mat)
    return o


# the sky: the game's own starfield
w = bpy.data.worlds.new('w')
sc.world = w
w.use_nodes = True
env = w.node_tree.nodes.new('ShaderNodeTexEnvironment')
env.image = bpy.data.images.load(os.path.join(ROOT, 'assets', 'images', 'space-sky.jpg'))
bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
w.node_tree.links.new(env.outputs['Color'], bg.inputs['Color'])
bg.inputs['Strength'].default_value = 0.8

# the infographic labels' anchors (tools/briefing.py draws them): name -> a function of nothing giving the point in the
# world at the current frame, or ('screen', x, y) for a spot fixed on screen (0..1, from the top left)
ANCHORS = {}
ARC_TOPS = []


def heliovora(phase, arcs=0):
    """The Heliovora as it is in the game: the gold star just inside its canopy (plates, fronds, trunks; phase 1 sealed,
    2 cracking, 3 torn), plasma arcs looping out of the cracks once it breaks (src/client/plasmaArcs.ts)."""
    load('star', (0, 0, 0), R * 0.92)
    plates = {1: 'canopy_plates_p1', 2: 'canopy_plates_p2', 3: 'canopy_plates_p3'}[phase]
    fronds = 'canopy_fronds_p3' if phase >= 3 else 'canopy_fronds_p1'
    for layer, tilt in ((plates, (0.3, 0.1, 0.4)), (fronds, (-0.2, 0.5, 1.1)), ('canopy_trunks', (0.6, -0.3, 2.0))):
        load(layer, (0, 0, 0), R, tilt)
    from mathutils import Quaternion as Q
    ARC_TOPS.clear()
    spots = [((-0.8, -0.2, 0.55), 0.4, 0.75), ((0.75, -0.25, 0.6), 1.9, 0.9), ((0.95, -0.1, -0.3), 0.8, 0.7), ((-0.9, -0.15, -0.4), 2.6, 0.65), ((0.1, 0.1, 1), 1.2, 0.85)]
    for d, spin, span in spots[:arcs]:
        n = V(d).normalized()
        a = load('plasma_arc', tuple(n * R), R * span)
        a.rotation_mode = 'QUATERNION'
        a.rotation_quaternion = V((0, 0, 1)).rotation_difference(n) @ Q(V((0, 0, 1)), spin)
        ARC_TOPS.append(n * R * (1 + 0.75 * span))


R = 9.0  # the star's radius in its shots (the models are radius 1)
F = FRAMES
cam = camera()

if SHOT == 'garden':
    # the garden world turning in its star's gold light
    load('planet_terrestrial', (0, 0, 0), 0.1, (0, 0, 0))
    p = bpy.data.objects['planet_terrestrial_root']
    key(p, 1, rotation_euler=(0, 0, 0))
    key(p, F, rotation_euler=(0, 0, math.radians(25)))
    # (the first cut had it filling the frame: pulled back, its gold star in view beyond it)
    load('star', (-80, 170, 36), 10)
    light((-80, 170, 36), 4e6, (1, 0.8, 0.45))
    light((-30, -40, 10), 200, (0.4, 0.6, 1), 'AREA', 30)
    aim(cam, 1, (-12, 40, 8), (14, -52, -2))
    aim(cam, F, (-14, 46, 9), (10, -44, -1))

elif SHOT == 'hollow':
    # the Heliovora, its canopy cracking, arcs looping out, its eye opening; we push in
    heliovora(2, arcs=3)
    ANCHORS['heliovora'] = lambda: V((-R * 0.62, -R * 0.55, R * 0.5))
    ANCHORS['arcs'] = lambda: V(ARC_TOPS[1])
    rim = load('core_rim', (0, -R * 1.03, 0.6), R * 0.55, (math.radians(-6), 0, 0))
    eye = load('core_eye', (0, -R * 1.04, 0.6), R * 0.55, (math.radians(-6), 0, 0))
    for o, k in ((rim, 0.5), (eye, 0.06)):
        key(o, 1, scale=(R * 0.55, R * 0.55, R * 0.55 * k))
        key(o, int(F * 0.45), scale=(R * 0.55, R * 0.55, R * 0.55 * k))
        key(o, int(F * 0.75), scale=(R * 0.55, R * 0.55, R * 0.55))
    light((0, -30, 10), 30000, (0.7, 0.35, 1), 'AREA', 20)
    light((0, 0, 0), 80000, (0.75, 0.35, 1))
    aim(cam, 1, (0, 0, 0.5), (6, -70, 8))
    aim(cam, F, (0, 0, 0.5), (2, -36, 3))

elif SHOT == 'carrier':
    # along the Seedbearer's flank, from the bow to the hangar's lit bay
    load('carrier')
    load('hangar')
    ANCHORS['seedbearer'] = ('screen', 0.42, 0.58)
    light((MID, 400, 300), 3, (1, 0.95, 0.9), 'SUN', at=(MID, 0, 0))
    light((MID, 200, 50), 2e6, (0.6, 0.8, 1))
    aim(cam, 1, (MID + 260, 30, 20), (MID + 420, 170, 70))
    aim(cam, F, (MID - 10, 30, 12), (MID + 90, 150, 45))

elif SHOT == 'pads':
    # the hangar deck: five fighters floating over their lanes, a pad lit with its beams and band
    load('hangar')
    for i in range(5):
        x = MID - 25 + i * 12.5
        f = load(f'fighter_{i}', (x, 28, 1.9), 1.0, (0, 0, math.pi))
        key(f, 1, location=(x, 28, 1.6 + 0.3 * math.sin(i)))
        key(f, F, location=(x, 28, 1.6 + 0.3 * math.sin(i + 2)))
        load(f'pad_{i}', (x - 3.2, 19, 0))
        load(f'pad_{i}_off' if i != 2 else f'pad_{i}', (x + 3.2, 19, 0))
    load('pad_2_on', (MID - 3.2, 19, 0))
    ANCHORS['pilotPad'] = lambda: V((MID - 3.2, 19, 0.1))
    ANCHORS['copilotPad'] = lambda: V((MID + 3.2, 19, 0.1))
    band = load('pad_2_band', (MID - 3.2, 19, 0))
    key(band, 1, rotation_euler=(0, 0, 0))
    key(band, F, rotation_euler=(0, 0, math.radians(14 * F / 24)))
    # soft: two 60 kW lamps over the glossy deck burned white pools onto it (first render)
    for z in (14, 30, 42):
        light((MID, z, 13), 2500, (1, 0.93, 0.82), 'AREA', 20, at=(MID, z, 0))
    aim(cam, 1, (MID - 3, 22, 2), (MID + 14, 6, 6))
    aim(cam, F, (MID - 3, 24, 2), (MID - 14, 7, 5))

elif SHOT == 'launch':
    # the squadron in its V, out over the dark toward the star
    load('star', (0, 700, 40), 30)
    load('star_shell_p2', (0, 700, 40), 30)
    light((0, 700, 40), 2e6, (0.7, 0.35, 1))
    light((0, -60, 30), 2000, (0.6, 0.8, 1), 'AREA', 40, at=(0, 0, 0))
    slots = [(0, 0, 0), (-14, -11, 0), (14, -11, 0), (-28, -22, 1), (28, -22, 1)]
    for i, (sx, sy, sz) in enumerate(slots):
        f = load(f'fighter_{i}', (sx, sy, sz), 1.0, (0, 0, math.pi))
        key(f, 1, location=(sx, sy, sz))
        key(f, F, location=(sx, sy + 3.2 * F, sz + 0.2 * math.sin(i)))
    aim(cam, 1, (0, 40, 2), (6, -60, 12))
    aim(cam, F, (0, 3.2 * F + 60, 2), (-4, 3.2 * F - 46, 9))

elif SHOT == 'tendril':
    # a tendril reaches for a fighter; it rolls clear
    heliovora(2, arcs=2)
    light((0, 0, 0), 80000, (0.75, 0.35, 1))
    light((10, -60, 20), 4000, (0.6, 0.8, 1), 'AREA', 30)
    fx, fy, fz = 6, -38, 3
    f = load('fighter_1', (fx, fy, fz), 1.0, (0, 0, 0))  # nose toward the star (Blender +Y)
    f.rotation_mode = 'XYZ'
    t = load('tendril', (0, -R, 0), 1.0)
    d = (V((fx, fy, fz)) - V((0, -R, 0)))
    t.rotation_mode = 'QUATERNION'
    t.rotation_quaternion = V((0, 0, 1)).rotation_difference(d.normalized())
    reach = d.length
    ANCHORS['tendril'] = lambda: t.matrix_world @ V((0, 0, 1))
    ANCHORS['you'] = lambda: f.matrix_world.translation.copy()
    key(t, 1, scale=(1.4, 1.4, 1))
    key(t, int(F * 0.55), scale=(1.6, 1.6, reach * 0.95))
    key(t, int(F * 0.7), scale=(1.4, 1.4, reach * 1.05))
    key(t, F, scale=(1.2, 1.2, reach * 0.6))
    key(f, 1, location=(fx, fy, fz), rotation_euler=(0, 0, 0))
    key(f, int(F * 0.5), location=(fx, fy, fz), rotation_euler=(0, 0, 0))
    key(f, int(F * 0.68), location=(fx + 9, fy - 2, fz + 1), rotation_euler=(0, math.radians(360), 0))  # the dodge: a barrel roll
    key(f, F, location=(fx + 12, fy - 4, fz + 1), rotation_euler=(0, math.radians(360), 0))
    aim(cam, 1, (3, -20, 1), (22, -66, 10))
    aim(cam, F, (5, -22, 1), (26, -62, 8))

elif SHOT == 'rift':
    # the rift open, its eye wide, the squadron's guns on it
    heliovora(2, arcs=4)
    ANCHORS['rift'] = lambda: V((0, -R * 1.05, 0.6))
    load('core_rim', (0, -R * 1.03, 0.6), R * 0.55, (math.radians(-6), 0, 0))
    load('core_eye', (0, -R * 1.04, 0.6), R * 0.55, (math.radians(-6), 0, 0))
    light((0, 0, 0), 120000, (1, 0.6, 0.4))
    light((0, -60, 20), 4000, (0.6, 0.8, 1), 'AREA', 30)
    las = emit_mat('laser', (0.3, 1, 0.9), 25)
    eye_at = V((0, -R * 1.05, 0.6))
    for i, (x, y, z) in enumerate([(-8, -46, 2), (7, -50, -2), (0, -56, 5)]):
        load(f'fighter_{i}', (x, y, z), 1.0, (0, 0, 0))
        for k in range(6):  # bursts of fire, on and off
            bm = beam(f'laser{i}{k}', (x, y + 4, z), eye_at, 0.09, las)
            on = int(F * (0.15 + k * 0.13 + i * 0.03))
            for fr, vis in ((1, False), (on, True), (on + 3, False)):
                bm.hide_render = not vis
                bm.keyframe_insert('hide_render', frame=fr)
    aim(cam, 1, (0, -10, 0.5), (14, -78, 10))
    aim(cam, F, (0, -10, 0.5), (8, -64, 6))

elif SHOT == 'reborn':
    # the star burns gold again, and the garden world beyond it blooms
    s = load('star', (0, 0, 0), R)
    ANCHORS['keepClear'] = lambda: V((-R * 0.7, -R * 0.5, R * 0.45))
    key(s, 1, scale=(R, R, R))
    key(s, F, scale=(R * 1.12,) * 3)
    load('planet_terrestrial', (34, 60, 8), 0.05)
    light((0, 0, 0), 300000, (1, 0.78, 0.4))
    aim(cam, 1, (6, 10, 2), (-6, -40, 4))
    aim(cam, F, (10, 20, 3), (-10, -60, 8))

for o in sc.objects:  # smooth moves, no overshoot
    if o.animation_data and o.animation_data.action:
        for fc in o.animation_data.action.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = 'BEZIER' if fc.data_path != 'hide_render' else 'CONSTANT'
try:
    sc.render.engine = 'BLENDER_EEVEE'
except TypeError:
    pass
sc.eevee.use_bloom = True
sc.eevee.bloom_intensity = 0.06
sc.eevee.taa_render_samples = 16
sc.render.resolution_x, sc.render.resolution_y = 1280, 720
sc.render.image_settings.file_format = 'PNG'
os.makedirs(OUT, exist_ok=True)
# where each label's anchor is on screen, frame by frame (x, y from the top left, 0..1; seen: in front of the camera
# and inside the frame), for tools/briefing.py's infographics
from bpy_extras.object_utils import world_to_camera_view
track = {}
for fr in range(1, FRAMES + 1):
    sc.frame_set(fr)
    row = {}
    for name, a in ANCHORS.items():
        if isinstance(a, tuple):
            row[name] = [a[1], a[2], True]
            continue
        p = world_to_camera_view(sc, cam, a())
        row[name] = [round(p.x, 4), round(1 - p.y, 4), bool(p.z > 0 and 0.02 < p.x < 0.98 and 0.02 < p.y < 0.98)]
    track[fr] = row
json.dump(track, open(os.path.join(OUT, 'anchors.json'), 'w'))
print('ANCHORS', SHOT, list(ANCHORS))
if os.environ.get('ANCHORS_ONLY') != '1':
    sc.render.filepath = os.path.join(OUT, '')
    bpy.ops.render.render(animation=True)
