# The boarding pads (playtest: "could we make the pilot/copilot pads look more like this?", two mockups: a low dark
# metal disc with a segmented glowing ring in the fighter's colour, engraved inner circles, little cyan lights round
# its rim and faint hologram lines either side; stood on, the ring blazes, the inner circles light up and a
# see-through holographic band rises round you, facing the fighter). Per fighter i (fighter.py TINTS):
#   pad_i.glb     the pad, READY (with a collider: you step up onto it)
#   pad_i_on.glb  what lights up when you stand on it (hangar.ts shows it)
# Authored at the origin like hangar.py (Blender X = scene x, Blender Y = scene z, placed turned 180°): +Y faces the
# fighter. Run: npm run models -- pads.py   (PREVIEW=1 also renders docs/previews/pad_*.png)
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh, bpy
from mathutils import Vector as V
from waitlib import clear, export, mat, srgb

DOCS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'docs', 'previews')
PREVIEW = os.environ.get('PREVIEW') == '1'
TINTS = ['#2fe6d0', '#ff9a33', '#7fe04d', '#ff5ab4', '#ffd93f']  # fighter.py TINTS
R, H = 1.45, 0.12  # the disc: radius (pads.ts PAD_R 1.3 is where it counts as standing on it), height
scene = bpy.context.scene
clear()


def obj(name, bm, m, two_sided=False):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    me.materials.append(m)
    if two_sided:
        m.use_backface_culling = False
    return o


def arc(name, r0, r1, a0, a1, z0, z1, m, seg=24):
    """A solid ring sector: radii r0..r1, angles a0..a1 (degrees, 90 = +Y = toward the fighter), heights z0..z1."""
    bm = bmesh.new()
    n = max(2, int(seg * abs(a1 - a0) / 90) + 1)
    rings = []
    for k in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * k / n)
        c, s = math.cos(a), math.sin(a)
        rings.append([bm.verts.new((r * c, r * s, z)) for r, z in ((r0, z0), (r1, z0), (r1, z1), (r0, z1))])
    for k in range(n):
        A, B = rings[k], rings[k + 1]
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new((A[i], A[j], B[j], B[i]))
    if abs(a1 - a0) < 359.9:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj(name, bm, m)


def wall(name, r, a0, a1, z0, z1, m, seg=40):
    """A thin open band of radius r: the hologram."""
    bm = bmesh.new()
    n = max(2, int(seg * abs(a1 - a0) / 180))
    col = []
    for k in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * k / n)
        col.append((bm.verts.new((r * math.cos(a), r * math.sin(a), z0)), bm.verts.new((r * math.cos(a), r * math.sin(a), z1))))
    for k in range(n):
        bm.faces.new((col[k][0], col[k + 1][0], col[k + 1][1], col[k][1]))
    return obj(name, bm, m, two_sided=True)


def cyl(name, r, z0, z1, m, seg=48):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=z1 - z0)
    for v in bm.verts:
        v.co.z += (z0 + z1) / 2
    return obj(name, bm, m)


def box(name, x0, x1, y0, y1, z0, z1, m, rot=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    c, s = math.cos(rot), math.sin(rot)
    for v in bm.verts:
        x, y, z = (x0 + x1) / 2 + v.co.x * (x1 - x0), (y0 + y1) / 2 + v.co.y * (y1 - y0), (z0 + z1) / 2 + v.co.z * (z1 - z0)
        v.co = V((x * c - y * s, x * s + y * c, z))
    return obj(name, bm, m)


METAL = mat('PadMetal', srgb('#2c3138'), rough=.45, metal=.75)
EDGE = mat('PadEdge', srgb('#1b1f24'), rough=.5, metal=.8)
GROOVE = mat('PadGroove', srgb('#15181c'), rough=.7, metal=.5)
CYAN = mat('PadRimLight', srgb('#8ff4ff'), rough=.3, emit=5, emit_color=srgb('#8ff4ff'))
SEGS = [(a + 6, a + 84) for a in (0, 90, 180, 270)]  # four arcs, gaps between them


def holo_lines(prefix, tint_m, a_center, height):
    """Faint hologram lines standing at the pad's side."""
    out = []
    for k, (da, h) in enumerate(((-4, 1.0), (0, 1.35), (4, 0.8))):
        a = math.radians(a_center + da)
        x, y = 1.5 * math.cos(a), 1.5 * math.sin(a)
        out.append(box(f'{prefix}Line', x - 0.012, x + 0.012, y - 0.012, y + 0.012, H, H + h * height, tint_m))
    return out


def build(i, tint):
    c = srgb(tint)
    ready = mat(f'PadRing{i}', c, rough=.3, emit=2.2, emit_color=c)
    faint = mat(f'PadHolo{i}', c, rough=1, emit=.8, emit_color=c, blend=True, alpha=.35)
    parts = [
        cyl('padBase', R, 0, H - 0.03, EDGE),
        cyl('padTop', R - 0.07, H - 0.03, H, METAL),  # a bevelled step to the top
        arc('padGroove', 0.64, 0.68, 0, 360, H, H + 0.003, GROOVE),
        arc('padGroove', 0.95, 0.98, 0, 360, H, H + 0.003, GROOVE),
        arc('padGrooveOuter', 1.36, 1.38, 0, 360, H, H + 0.003, GROOVE),
    ]
    parts += [arc('padRing', 1.18, 1.32, a0, a1, H, H + 0.006, ready) for a0, a1 in SEGS]
    for k in range(8):  # little cyan lights in the rim
        a = math.radians(22.5 + k * 45)
        parts.append(box('padRimLight', R - 0.004, R + 0.012, -0.09, 0.09, 0.035, 0.065, CYAN, rot=a))
    parts += holo_lines('padIdle', faint, 0, 0.7) + holo_lines('padIdle', faint, 180, 0.7)
    col = cyl('pad_collider', R, 0, H, EDGE)
    export(f'pad_{i}.glb', parts + [col])
    for o in parts + [col]:
        bpy.data.objects.remove(o)

    bright = mat(f'PadBlaze{i}', c, rough=.3, emit=7, emit_color=c)
    lit = mat(f'PadLit{i}', c, rough=.3, emit=3.5, emit_color=c)
    band = mat(f'PadBand{i}', c, rough=1, emit=.5, emit_color=c, blend=True, alpha=.13)
    edge = mat(f'PadBandEdge{i}', c, rough=1, emit=2.5, emit_color=c, blend=True, alpha=.7)
    panel = mat(f'PadPanel{i}', c, rough=1, emit=1.2, emit_color=c, blend=True, alpha=.28)
    on = [arc('onRing', 1.15, 1.35, a0, a1, H + 0.006, H + 0.016, bright) for a0, a1 in SEGS]
    on += [arc('onCircle', 0.64, 0.68, 0, 360, H + 0.004, H + 0.008, lit), arc('onCircle', 0.95, 0.98, 0, 360, H + 0.004, H + 0.008, lit)]
    on += [arc('onDash', 0.78, 0.86, a, a + 12, H + 0.004, H + 0.008, lit) for a in range(0, 360, 30)]
    # the hologram band round you, open at the back, facing the fighter; its edges brighter, three panels on it
    a0, a1, z0, z1 = -5, 185, 0.95, 1.4
    on += [wall('onBand', 1.6, a0, a1, z0, z1, band), wall('onBandEdge', 1.6, a0, a1, z0, z0 + 0.018, edge), wall('onBandEdge', 1.6, a0, a1, z1 - 0.018, z1, edge)]
    for ac in (55, 90, 125):
        on.append(wall('onPanel', 1.585, ac - 11, ac + 11, z0 + 0.07, z1 - 0.07, panel))
    on += holo_lines('onLine', edge, 0, 1.0) + holo_lines('onLine', edge, 180, 1.0)
    export(f'pad_{i}_on.glb', on)
    return on


if PREVIEW:
    build(2, TINTS[2])
    # put the READY pad back for the picture
    bpy.ops.import_scene.gltf(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'models', 'pad_2.glb'))
    for o in bpy.context.selected_objects:
        if o.parent is None:
            o.rotation_euler = (0, 0, 0)
        if 'collider' in o.name:
            o.hide_render = True
    try:
        scene.render.engine = 'BLENDER_EEVEE'
    except TypeError:
        pass
    scene.eevee.use_bloom = True
    scene.render.resolution_x, scene.render.resolution_y = 900, 520
    w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True
    next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs['Color'].default_value = (0.01, 0.012, 0.016, 1)
    fl = bpy.data.meshes.new('floor'); bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=8); bm.to_mesh(fl)
    fo = bpy.data.objects.new('floor', fl); scene.collection.objects.link(fo); fl.materials.append(mat('Floor', srgb('#3a4048'), rough=.4, metal=.6))
    ld = bpy.data.lights.new('l', 'POINT'); ld.energy = 400; lo = bpy.data.objects.new('l', ld); lo.location = (0, 2, 4); scene.collection.objects.link(lo)
    cd = bpy.data.cameras.new('c'); cd.lens = 30; cam = bpy.data.objects.new('c', cd); scene.collection.objects.link(cam); scene.camera = cam
    cam.location = (0.6, -4.6, 2.6)
    cam.rotation_euler = (V((0, 0.4, 0.6)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    os.makedirs(DOCS, exist_ok=True)
    scene.render.filepath = os.path.join(DOCS, 'pad_on.png')
    bpy.ops.render.render(write_still=True)
    for o in list(scene.objects):
        if o.name.startswith('on'):
            o.hide_render = True
    scene.render.filepath = os.path.join(DOCS, 'pad_ready.png')
    bpy.ops.render.render(write_still=True)
else:
    for i, t in enumerate(TINTS):
        on = build(i, t)
        for o in on:
            bpy.data.objects.remove(o)
