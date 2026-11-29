# Key art (the scene thumbnail): the Heliovora, its near-black canopy torn open over the gold star, ultraviolet fronds,
# plasma arcs looping out of the cracks, its rift eye open, and the five painted fighters coming in, on the game's own
# starry sky. Imports the exported GLBs, so it always matches the game.
# Run: /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python tools/blender/keyart.py -- OUT.png
import math, os, sys
import bpy
from mathutils import Vector as V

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

# the star: gold underneath (just inside the canopy, as in the game), the canopy's three layers cracking (phase 2: the
# black crust, gold seams and ultraviolet fronds read best), the
# rift and its eye facing the camera (Blender -Y)
R = 9.0
load('star', (0, 0, 0), R * 0.92)
for layer, tilt in (('canopy_plates_p2', (0.3, 0.1, 0.4)), ('canopy_fronds_p1', (-0.2, 0.5, 1.1)), ('canopy_trunks', (0.6, -0.3, 2.0))):
    load(layer, (0, 0, 0), R, tilt)
# plasma arcs looping out of the cracks (src/client/plasmaArcs.ts; spans 14-36 m on a 41 m star), round the limb
for d, spin, span in (((-0.8, -0.2, 0.55), 0.4, 0.75), ((0.75, -0.25, 0.6), 1.9, 0.9), ((0.95, -0.1, -0.3), 0.8, 0.7), ((-0.9, -0.15, -0.4), 2.6, 0.65), ((0.1, 0.1, 1), 1.2, 0.85)):
    n = V(d).normalized()
    root = load('plasma_arc', tuple(n * R), R * span)
    root.rotation_mode = 'QUATERNION'
    from mathutils import Quaternion as Q
    root.rotation_quaternion = V((0, 0, 1)).rotation_difference(n) @ Q(V((0, 0, 1)), spin)
load('core_rim', (0, -R * 1.03, 0.6), R * 0.55, (math.radians(-6), 0, 0))
load('core_eye', (0, -R * 1.04, 0.6), R * 0.55, (math.radians(-6), 0, 0))
# the squadron, coming in on the star from the lower left and right (glTF fighters face scene +z = Blender -Y)
for i, (x, y, z, yaw) in enumerate([(-11, -26, -4, 205), (-5.5, -31, -6.5, 195), (7, -28, -5, 160), (13, -33, -2.5, 150), (1, -37, -8, 180)]):
    load(f'fighter_{i}', (x, y, z), 0.42, (math.radians(-12), 0, math.radians(yaw)))

# the sky: the game's own starfield
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
nt = w.node_tree
env = nt.nodes.new('ShaderNodeTexEnvironment')
env.image = bpy.data.images.load(os.path.join(ROOT, 'assets', 'images', 'space-sky.jpg'))
bg = next(n for n in nt.nodes if n.type == 'BACKGROUND')
nt.links.new(env.outputs['Color'], bg.inputs['Color'])
bg.inputs['Strength'].default_value = 0.9
# light: the star's own gold glow, and a cool rim on the fighters from behind the camera
for loc, e, col, kind in (((0, 0, 0), 60000, (1, 0.7, 0.35), 'POINT'), ((-8, -60, 12), 9000, (0.6, 0.8, 1), 'AREA'), ((20, -40, -10), 3000, (0.8, 0.5, 1), 'AREA')):
    ld = bpy.data.lights.new('l', kind); ld.energy = e; ld.color = col
    if kind == 'AREA': ld.size = 12
    lo = bpy.data.objects.new('l', ld); lo.location = loc; sc.collection.objects.link(lo)
    lo.rotation_euler = (V((0, 0, 0)) - V(loc)).to_track_quat('-Z', 'Y').to_euler()
try: sc.render.engine = 'BLENDER_EEVEE'
except TypeError: pass
sc.eevee.use_bloom = True
sc.eevee.bloom_intensity = 0.08
sc.render.resolution_x, sc.render.resolution_y = 1600, 900
cd = bpy.data.cameras.new('c'); cd.lens = 34
cam = bpy.data.objects.new('c', cd); sc.collection.objects.link(cam); sc.camera = cam
cam.location = (2, -62, -9)
cam.rotation_euler = (V((0, 0, 1.5)) - V(cam.location)).to_track_quat('-Z', 'Y').to_euler()
sc.render.filepath = OUT
bpy.ops.render.render(write_still=True)
