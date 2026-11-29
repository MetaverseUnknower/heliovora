# The boarding pads (playtest: "could we make the pilot/copilot pads look more like this?", two mockups: a low dark
# metal disc with a segmented glowing ring in the fighter's colour, engraved inner circles and little cyan lights round
# its rim; stood on, the ring blazes, the inner circles light up and a see-through hologram band rises round you,
# facing the fighter). Playtest of the first, geometric, try: "they look janky" (flat arcs blown out to white in the
# explorer, stray hologram sticks, a black puck). So the artwork is painted: a slim plate under a decal whose
# transparent parts are black (the explorer doesn't dim glow by transparency, so black is what keeps them dark), soft
# glow halos and smooth circles baked in. Per fighter i (fighter.py TINTS):
#   pad_i.glb     the plate and its READY decal (with a collider: you step up onto it)
#   pad_i_on.glb  stood on: the blazing decal and the hologram band (hangar.ts shows it)
# Authored at the origin like hangar.py (Blender X = scene x, Blender Y = scene z, placed turned 180°): +Y faces the
# fighter. Run: npm run models -- pads.py   (PREVIEW=1 also renders docs/previews/pad_*.png)
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh, bpy
import numpy as np
from mathutils import Vector as V
from waitlib import clear, export, hexs, image, mat, srgb

DOCS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'docs', 'previews')
PREVIEW = os.environ.get('PREVIEW') == '1'
TINTS = ['#2fe6d0', '#ff9a33', '#7fe04d', '#ff5ab4', '#ffd93f']  # fighter.py TINTS
R, H = 1.45, 0.06  # the plate: radius (pads.ts PAD_R 1.3 counts as standing on it), height
scene = bpy.context.scene
clear()
N = 768
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
U = (xx + 0.5) / N * 2 - 1
W = (yy + 0.5) / N * 2 - 1
RR = np.hypot(U, W)
ANG = (np.degrees(np.arctan2(W, U)) + 360) % 360


def band(r, w, soft=0.004):
    """1 on the circle of radius r (half-width w), anti-aliased."""
    return np.clip((w - np.abs(RR - r)) / soft + 0.5, 0, 1)


def glow(r, sigma):
    return np.exp(-((RR - r) / sigma) ** 2)


def segs(gap=5.0, n=4):
    """1 inside the ring's arcs, 0 in the gaps (soft-edged)."""
    a = ANG % (360 / n)
    d = np.minimum(a, 360 / n - a)
    return np.clip((d - gap) / 1.2 + 0.5, 0, 1)


def decal(tint, on):
    t = np.array(hexs(tint), np.float32)
    cyan = np.array(hexs('#8ff4ff'), np.float32)
    rgb = np.zeros((N, N, 3), np.float32)
    alpha = np.zeros((N, N), np.float32)

    def add(mask, col, a):
        nonlocal rgb, alpha
        rgb = rgb * (1 - mask[..., None]) + col * mask[..., None]
        alpha = np.maximum(alpha, mask * a)

    # engraved circles: dark lines (black, partly opaque: they darken the plate and give off nothing)
    for r in (0.44, 0.66, 0.95):
        g = band(r, 0.006)
        alpha = np.maximum(alpha, g * 0.55)
        rgb *= 1 - g[..., None]
    ring = band(0.855, 0.05 if on else 0.042) * segs(4.5)
    halo = (glow(0.855, 0.09 if on else 0.06) * segs(3.0)) * (0.55 if on else 0.32)
    hot = t * (0.65 + 0.35 * on) + (1 - t) * (0.35 if on else 0.0)  # stood on, the ring runs hotter, toward white
    add(np.clip(halo, 0, 1), t * 0.8, 1)
    add(ring, hot, 1)
    if on:
        for r in (0.44, 0.66):
            m = band(r, 0.009)
            add(m, t, 1)
            add(glow(r, 0.03) * 0.35, t * 0.7, 1)
        dash = band(0.55, 0.025) * (((ANG + 4) % 30) < 10)
        add(dash.astype(np.float32), t * 0.9, 1)
    # cyan lights set in the rim
    for a in [math.radians(22.5 + k * 45) for k in range(8)]:  # beams() rises from each (RIM_LIGHTS)
        cx, cy = 0.975 * math.cos(a), 0.975 * math.sin(a)
        d = np.hypot((U - cx) * 1.0, (W - cy) * 1.0)
        dot = np.clip((0.018 - d) / 0.004 + 0.5, 0, 1)
        add(dot, cyan, 1)
    alpha *= RR < 1
    return rgb, alpha


def holo(tint):
    """The band's texture: a soft gradient, bright edges top and bottom, three panels across the middle."""
    h, w = 128, 1024
    t = np.array(hexs(tint), np.float32)
    y = (np.arange(h, dtype=np.float32) + 0.5) / h
    x = (np.arange(w, dtype=np.float32) + 0.5) / w
    Y, X = np.meshgrid(y, x, indexing='ij')
    a = 0.07 + 0.08 * np.exp(-((Y - 0.5) / 0.35) ** 2)
    a = np.maximum(a, np.exp(-((Y - 0.04) / 0.025) ** 2) * 0.8)
    a = np.maximum(a, np.exp(-((Y - 0.96) / 0.025) ** 2) * 0.8)
    for cx in (0.36, 0.5, 0.64):
        inside = (np.abs(X - cx) < 0.05) & (np.abs(Y - 0.5) < 0.28)
        frame = inside & ((np.abs(X - cx) > 0.045) | (np.abs(Y - 0.5) > 0.25))
        a = np.where(inside, np.maximum(a, 0.22), a)
        a = np.where(frame, 0.75, a)
    fade = np.clip(np.minimum(X, 1 - X) / 0.08, 0, 1)  # its ends fade out
    a *= fade
    return t[None, None] * np.ones((h, w, 1), np.float32) * a[..., None], a  # premultiplied: faint parts give off little


def beam_tex(tint):
    """A beam of light: bright at its foot, fading as it rises; soft at its sides."""
    h, w = 256, 32
    t = np.array(hexs(tint), np.float32)
    y = (np.arange(h, dtype=np.float32) + 0.5) / h  # 0 = the foot (uv v 0)
    x = (np.arange(w, dtype=np.float32) + 0.5) / w
    Y, X = np.meshgrid(y, x, indexing='ij')
    a = (1 - Y) ** 1.6 * np.exp(-((X - 0.5) / 0.22) ** 2)
    core = np.exp(-((X - 0.5) / 0.07) ** 2) * (1 - Y) ** 2.5
    rgb = t * a[..., None] + (1 - t) * core[..., None] * 0.6  # a whiter core
    return np.clip(rgb, 0, 1), np.clip(a + core * 0.3, 0, 1)


DECAL_R = R - 0.055  # the decals' half-width: the rim lights sit at 0.975 of it
RIM_LIGHTS = [math.radians(22.5 + k * 45) for k in range(8)]  # the decal's cyan rim lights (keep in step with decal())


def beams(name, m):
    """A beam of light rising from each of the rim's eight lights (playtest: "make these uplights visible from all angles
    and make them match up with the lights around the pad"), of uneven heights; each three panels 60 degrees apart, so
    from any side at least two face you and it reads as a round shaft."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new()
    rnd = np.random.default_rng(3)
    r = 0.975 * DECAL_R
    for a in RIM_LIGHTS:
        cx, cy = r * math.cos(a), r * math.sin(a)
        top = H + rnd.uniform(1.6, 2.6)
        w = 0.075
        for k in range(3):
            ang = a + k * math.pi / 3
            dx, dy = -math.sin(ang) * w, math.cos(ang) * w
            corners = ((cx - dx, cy - dy, H), (cx + dx, cy + dy, H), (cx + dx, cy + dy, top), (cx - dx, cy - dy, top))
            # front and back as real faces: the explorer drew these one-sided whatever the material said (playtest:
            # "i still see some beams that disappear based on my angle")
            for order in ((0, 1, 2, 3), (1, 0, 3, 2)):
                vs = [bm.verts.new(corners[i]) for i in order]
                f = bm.faces.new(vs)
                for loop, i in zip(f.loops, order):
                    loop[uv].uv = ((0, 0), (1, 0), (1, 1), (0, 1))[i]
    # check: each beam's foot on a rim light (the decal's dots at 0.975 of DECAL_R)
    feet = [V((sum(v.co.x for v in f.verts) / 4, sum(v.co.y for v in f.verts) / 4, 0)) for f in bm.faces]
    worst = max(min((ft - V((r * math.cos(a), r * math.sin(a), 0))).length for a in RIM_LIGHTS) for ft in feet)
    bm.normal_update()
    # every panel has a twin facing the other way
    ns = [f.normal.copy() for f in bm.faces]
    unpaired = sum(1 for i in range(0, len(ns), 2) if ns[i].dot(ns[i + 1]) > -0.99)
    print('CHECK beams', len(feet) // 6, 'on rim lights, worst foot off by', round(worst, 4), 'm; faces', len(ns), 'unpaired', unpaired)
    assert unpaired == 0
    assert worst < 0.01
    return obj(name, bm, m, two_sided=True)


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


def cyl(name, r0, r1, z0, z1, m, seg=64):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r0, radius2=r1, depth=z1 - z0)
    for v in bm.verts:
        v.co.z += (z0 + z1) / 2
    return obj(name, bm, m)


def quad(name, r, z, m):
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new()
    vs = [bm.verts.new((x * r, y * r, z)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    f = bm.faces.new(vs)
    for loop in f.loops:
        loop[uv].uv = ((loop.vert.co.x / r + 1) / 2, (loop.vert.co.y / r + 1) / 2)
    return obj(name, bm, m)


def wall(name, r, a0, a1, z0, z1, m, seg=48):
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new()
    col = []
    for k in range(seg + 1):
        a = math.radians(a0 + (a1 - a0) * k / seg)
        col.append((bm.verts.new((r * math.cos(a), r * math.sin(a), z0)), bm.verts.new((r * math.cos(a), r * math.sin(a), z1)), k / seg))
    # both faces, as real geometry: the explorer culls a face's back whatever the material says (playtest: "i cannot
    # see the light up outline ... from the inside - only from the outside"), so the inside gets its own copy
    inner = [(bm.verts.new(a.co), bm.verts.new(b.co), u) for a, b, u in col]
    for side, cs in ((0, col), (1, inner)):
        for k in range(seg):
            q = ((cs[k][0], 0, cs[k][2]), (cs[k + 1][0], 0, cs[k + 1][2]), (cs[k + 1][1], 1, cs[k + 1][2]), (cs[k][1], 1, cs[k][2]))
            if side:
                q = q[::-1]
            f = bm.faces.new([v for v, _, _ in q])
            for loop, (_, v, u) in zip(f.loops, q):
                loop[uv].uv = (1 - u, v)
    return obj(name, bm, m, two_sided=True)


PLATE = mat('PadPlate', srgb('#3a4048'), rough=.35, metal=.8)
SKIRT = mat('PadSkirt', srgb('#1e2227'), rough=.5, metal=.8)


def plate(fname, decal_m):
    parts = [
        cyl('padSkirt', R, R - 0.05, 0, H - 0.015, SKIRT),  # a bevelled edge up to the top
        cyl('padTop', R - 0.05, R - 0.06, H - 0.015, H, PLATE),
        quad('padDecal', DECAL_R, H + 0.002, decal_m),
    ]
    col = cyl('pad_collider', R, R, 0, H, SKIRT, seg=16)
    export(fname, parts + [col])
    for o in parts + [col]:
        bpy.data.objects.remove(o)


def build(i, tint):
    rgb, a = decal(tint, False)
    plate(f'pad_{i}.glb', mat(f'PadDecal{i}', (1, 1, 1), image(f'pad_decal_{i}', rgb, a), rough=.4, emit=1.6, emit_img=True, blend=True))
    # unlit: a copilot's pad before its fighter has a pilot (playtest: "keep the copilot pad there just not lit up or
    # active"): grey arcs, barely glowing, the rim lights dim
    rgb, a = decal('#59606a', False)
    rgb *= 0.55
    plate(f'pad_{i}_off.glb', mat(f'PadDecalOff{i}', (1, 1, 1), image(f'pad_decal_off_{i}', rgb, a), rough=.4, emit=0.35, emit_img=True, blend=True))

    rgb, a = decal(tint, True)
    lit = mat(f'PadDecalOn{i}', (1, 1, 1), image(f'pad_decal_on_{i}', rgb, a), rough=.4, emit=2.2, emit_img=True, blend=True)
    hrgb, ha = holo(tint)
    band_m = mat(f'PadBand{i}', (1, 1, 1), image(f'pad_band_{i}', hrgb, ha), rough=1, emit=1.6, emit_img=True, blend=True)
    brgb, ba = beam_tex(tint)
    beam_m = mat(f'PadBeam{i}', (1, 1, 1), image(f'pad_beam_{i}', brgb, ba), rough=1, emit=2.0, emit_img=True, blend=True)
    on = [quad('onDecal', DECAL_R, H + 0.004, lit), beams('onBeams', beam_m)]
    export(f'pad_{i}_on.glb', on)
    # the hologram band on its own, so the game can turn it slowly round you (playtest: "slowly rotate around the pad")
    band = [wall('onBand', 1.55, -10, 190, 0.95, 1.4, band_m)]
    export(f'pad_{i}_band.glb', band)
    return on + band


if PREVIEW:
    build(2, TINTS[2])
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
# every pad is built and exported either way (a PREVIEW run once exported only the green one, and the other four kept
# their old beams: playtest "i still see some beams that disappear based on my angle")
for i, t in enumerate(TINTS):
    if PREVIEW and i == 2:
        continue  # built above, for the preview
    for o in build(i, t):
        bpy.data.objects.remove(o)
