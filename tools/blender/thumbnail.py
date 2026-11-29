# The World's thumbnail (playtest: "can you create a cool thumbnail for this game in Blender"): an attack run. Low and
# close behind a fighter banking in, guns blazing, its wingmates firing beside it, all of them on the Heliovora's open
# rift eye; the near-black canopy cracking gold over its star, ultraviolet leaves, plasma arcs looping off it. Imports
# the game's own GLBs, so it matches what you fly. tools/thumb.py adds the title.
# Run: /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python tools/blender/thumbnail.py -- OUT.png
import math, os, sys
import bpy
from mathutils import Quaternion as Q, Vector as V

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene


def load(name, loc=(0, 0, 0), scale=1.0, rot=(0, 0, 0)):
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'assets', 'models', name + '.glb'))
    objs = list(bpy.context.selected_objects)
    root = bpy.data.objects.new(name + '_root', None)
    sc.collection.objects.link(root)
    for o in objs:
        if o.parent is None:
            o.parent = root
    root.location, root.scale, root.rotation_euler = loc, (scale, scale, scale), rot
    return root


def emit(name, col, k):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Emission'].default_value = (*col, 1)
    b.inputs['Emission Strength'].default_value = k
    return m


def bolt(a, b, mat, r=0.05):
    d = V(b) - V(a)
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=r, depth=d.length, location=(V(a) + V(b)) / 2)
    o = bpy.context.active_object
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = V((0, 0, 1)).rotation_difference(d.normalized())
    o.data.materials.append(mat)


# the Heliovora: its gold star inside the cracking canopy (plates, ultraviolet fronds, trunks), its rift eye open toward
# us (Blender -Y), plasma arcs looping off the limb
R = 9.0
load('star', (0, 0, 0), R * 0.92)
for layer, tilt in (('canopy_plates_p2', (0.3, 0.1, 0.4)), ('canopy_fronds_p1', (-0.2, 0.5, 1.1)), ('canopy_trunks', (0.6, -0.3, 2.0))):
    load(layer, (0, 0, 0), R, tilt)
load('core_rim', (0, -R * 1.03, 0.6), R * 0.55, (math.radians(-6), 0, 0))
load('core_eye', (0, -R * 1.04, 0.6), R * 0.55, (math.radians(-6), 0, 0))
for d, spin, span in (((-0.85, -0.25, 0.5), 0.4, 0.8), ((0.8, -0.3, 0.55), 1.9, 0.95), ((0.9, 0.1, -0.45), 0.8, 0.75), ((-0.2, 0.3, 1), 1.2, 0.85)):
    n = V(d).normalized()
    a = load('plasma_arc', tuple(n * R), R * span)
    a.rotation_mode = 'QUATERNION'
    a.rotation_quaternion = V((0, 0, 1)).rotation_difference(n) @ Q(V((0, 0, 1)), spin)

# the attack run: the lead fighter close in the foreground, banking; wingmates beside and beyond it; every gun on the eye
EYE = V((0, -R * 1.05, 0.6))
las = emit('laser', (0.3, 1, 0.9), 30)
# (yaw near 0: noses toward the star, engines toward us)
ships = [('fighter_2', (7.6, -32.5, -5.0), 0.42, (10, 30, 12)), ('fighter_1', (-6.5, -24, 1.8), 0.42, (10, -18, -12)),
         ('fighter_3', (8.5, -21, 2.6), 0.42, (12, 15, 20)), ('fighter_4', (-12, -16, -2.4), 0.42, (8, -10, -20))]
for name, loc, s, (px, ry, yz) in ships:
    load(name, loc, s, (math.radians(px), math.radians(ry), math.radians(yz)))
    to = (EYE - V(loc)).normalized()
    start = V(loc) + to * 2.4
    for k in range(4):  # bolts in flight, spaced toward the eye
        a = start + to * (k * 4.2 + 1.0)
        bolt(a, a + to * 2.2, las)

# the sky: the game's own starfield
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
env = w.node_tree.nodes.new('ShaderNodeTexEnvironment')
env.image = bpy.data.images.load(os.path.join(ROOT, 'assets', 'images', 'space-sky.jpg'))
bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
w.node_tree.links.new(env.outputs['Color'], bg.inputs['Color'])
bg.inputs['Strength'].default_value = 0.9
# light: the star's gold glow, a cool rim from behind us, a warm kick on the lead fighter's flank
for loc, e, col, kind in (((0, 0, 0), 70000, (1, 0.7, 0.35), 'POINT'), ((-10, -70, 14), 9000, (0.6, 0.8, 1), 'AREA'), ((10, -28, 2), 900, (1, 0.6, 0.3), 'POINT')):
    ld = bpy.data.lights.new('l', kind); ld.energy = e; ld.color = col
    if kind == 'AREA': ld.size = 14
    lo = bpy.data.objects.new('l', ld); lo.location = loc; sc.collection.objects.link(lo)
    lo.rotation_euler = (V((0, 0, 0)) - V(loc)).to_track_quat('-Z', 'Y').to_euler()
try: sc.render.engine = 'BLENDER_EEVEE'
except TypeError: pass
sc.eevee.use_bloom = True
sc.eevee.bloom_intensity = 0.09
sc.eevee.taa_render_samples = 64
sc.render.resolution_x, sc.render.resolution_y = 1600, 900
cd = bpy.data.cameras.new('c'); cd.lens = 30
cam = bpy.data.objects.new('c', cd); sc.collection.objects.link(cam); sc.camera = cam
cam.location = (7.5, -41, -5.5)
cam.rotation_euler = (V((-0.5, 0, 1.2)) - V(cam.location)).to_track_quat('-Z', 'Y').to_euler()
sc.render.filepath = OUT
bpy.ops.render.render(write_still=True)
