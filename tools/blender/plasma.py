# A plasma arc: a prominence looping out of the canopy's cracks as the star breaks free (playtest: "could we add huge
# plasma arcs that arc out from the cracks in the dyson sphere as it breaks apart?"). One loop, feet at x = -0.5 and
# +0.5 on the ground plane, rising along Blender +Z (scene up) to about 0.8, twisting a little out of its plane; a
# white-hot core in a translucent gold-orange sheath that swells toward the top, three thin filaments wound round it.
# The scene stands it on the star's surface, scales it to tens of metres, and grows and drains it
# (src/client/plasmaArcs.ts).
#   plasma_arc.glb
# Run: npm run models -- plasma.py   (PREVIEW=1 also renders docs/previews/plasma_arc.png)
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh, bpy
from mathutils import Vector as V
from waitlib import clear, export, mat, srgb

DOCS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'docs', 'previews')
PREVIEW = os.environ.get('PREVIEW') == '1'
clear()
scene = bpy.context.scene
N, SEG = 72, 12  # rings along the loop, sides per ring


def path(u):
    """The loop's centre line, u 0..1 foot to foot: a tall arch, leaning and twisting a little."""
    a = math.pi * u
    x = -0.5 * math.cos(a) + 0.05 * math.sin(3 * a)  # lopsided
    z = 0.8 * math.sin(a) ** 0.85 * (1 + 0.08 * math.sin(4 * a + 0.7)) - 0.04  # lumpy; feet just under the surface
    y = 0.09 * math.sin(2 * a) + 0.04 * math.sin(5 * a)
    return V((x, y, z))


def frame(u):
    p, q = path(max(0, u - 1e-3)), path(min(1, u + 1e-3))
    t = (q - p).normalized()
    n = t.cross(V((0, 1, 0)))
    if n.length < 1e-4:
        n = t.cross(V((1, 0, 0)))
    n.normalize()
    return t, n, t.cross(n).normalized()


def tube(name, radius, m, offset=None):
    """A tube swept along the path; radius(u) its thickness; offset(u, n, b) shifts its centre (for filaments)."""
    bm = bmesh.new()
    rings = []
    for i in range(N + 1):
        u = i / N
        c = path(u)
        _, n, b = frame(u)
        if offset:
            c = c + offset(u, n, b)
        r = radius(u)
        rings.append([bm.verts.new(c + (n * math.cos(2 * math.pi * k / SEG) + b * math.sin(2 * math.pi * k / SEG)) * r) for k in range(SEG)])
    for i in range(N):
        for k in range(SEG):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % SEG], rings[i + 1][(k + 1) % SEG], rings[i + 1][k]))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for f in me.polygons:
        f.use_smooth = True
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    me.materials.append(m)
    return o


# swelling toward the top, lumpy along its length, flaring where it roots
thick = lambda u: 0.036 * (0.55 + 0.75 * math.sin(math.pi * u)) * (1 + 0.25 * math.sin(11 * math.pi * u + 1.3) * math.sin(3 * math.pi * u)) + 0.03 * max(0, 1 - min(u, 1 - u) / 0.08) ** 2
CORE = mat('PlasmaCore', srgb('#fff4d8'), rough=.3, emit=14, emit_color=srgb('#fff0c8'))
SHEATH = mat('PlasmaSheath', srgb('#ff5a18'), rough=.4, emit=6, emit_color=srgb('#ff4a10'), blend=True, alpha=0.5)
STRAND = mat('PlasmaStrand', srgb('#ffb060'), rough=.4, emit=9, emit_color=srgb('#ff9a40'))
parts = [tube('core', lambda u: thick(u) * 0.42, CORE), tube('sheath', thick, SHEATH)]
for s in range(3):
    ph = 2 * math.pi * s / 3
    wind = lambda u, n, b, ph=ph: (n * math.cos(ph + 9 * math.pi * u) + b * math.sin(ph + 9 * math.pi * u)) * thick(u) * 1.25
    parts.append(tube(f'strand{s}', lambda u: 0.005, STRAND, wind))
# a wider, fainter outer glow, red at the edges
parts.append(tube('halo', lambda u: thick(u) * 1.9, mat('PlasmaHalo', srgb('#ff3010'), rough=.5, emit=3, emit_color=srgb('#ff2a08'), blend=True, alpha=0.22)))

if PREVIEW:
    try:
        scene.render.engine = 'BLENDER_EEVEE'
    except TypeError:
        pass
    scene.eevee.use_bloom = True
    scene.render.resolution_x, scene.render.resolution_y = 900, 600
    w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.004, 0.003, 0.008, 1)
    # the star's black crust underneath, for scale
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1.5, location=(0, 0, -1.5), segments=64, ring_count=32)
    bpy.context.object.data.materials.append(mat('Crust', srgb('#0a090d'), rough=.5, metal=.4))
    cd = bpy.data.cameras.new('c'); cd.lens = 40
    cam = bpy.data.objects.new('c', cd); scene.collection.objects.link(cam); scene.camera = cam
    cam.location = (0.35, -2.6, 0.75)
    cam.rotation_euler = (V((0, 0, 0.35)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    os.makedirs(DOCS, exist_ok=True)
    scene.render.filepath = os.path.join(DOCS, 'plasma_arc.png')
    bpy.ops.render.render(write_still=True)

export('plasma_arc.glb', parts)
